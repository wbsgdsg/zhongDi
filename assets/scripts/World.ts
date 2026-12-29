import { Camera, geometry, instantiate, Node, Prefab, screen, Vec3 } from 'cc';
import { Field, GROW, Homestead, Kind, Place, Pose, SceneLayout } from './Homestead';

const rad=Math.PI/180;
const names:Record<Kind,string>={field:'Field',pot:'Pot',inn:'Inn',stall:'Stall'};
export interface Selection { kind:Kind; index:number; pose:Pose }
function pose(n:Node):Pose {
    const {x,z}=n.worldPosition;
    const forward=n.forward;
    return {x,z,yaw:Math.round(Math.atan2(-forward.x,-forward.z)/(90*rad))*90};
}
export function layoutOf(scene:Node):SceneLayout {
    const nodes=scene.getChildByName('Layout')!;
    const point=(name:string)=>pose(nodes.getChildByName(name)!);
    const min=point('Min'),max=point('Max');
    return {
        bounds:{ minX:min.x,minZ:min.z,maxX:max.x,maxZ:max.z },
        inn:point('Inn'), stall:nodes.getChildByName('Stall')? point('Stall'):null,
        pot:nodes.getChildByName('Pot')? point('Pot'):null,rest:point('Rest'),
        fields:nodes.children.filter(n=>n.name==='Field').map(pose)
    };
}
function applyPose(node:Node,p:Pose,y=0) {
    node.setPosition(p.x,y,p.z); node.setRotationFromEuler(0,p.yaw,0);
}

// The editor owns the landscape and camera. Only the player's pieces are instantiated here.
export class World {
    private camera:Camera;
    private base: { position:Vec3, angles:Vec3, fov:number };
    private blades:{node:Node,base:Vec3}[]=[];
    private baseScales=new WeakMap<Node,Vec3>();
    private units: {node:Node, item:Pose, kind:Kind,index:number}[]=[];
    private pet:Node;
    private body:Node;
    private parts:Record<string,Node>={};
    private heading=-18;
    private t=0;
    private bounce=0;
    private zoom=1;
    private desired=1;
    private panX=0;
    private panZ=0;
    private pointer=new geometry.Ray();
    private vec=new Vec3();
    private ghost:Node|null=null;
    private hidden:Node|null=null;
    private models:Record<string,Prefab>={};
    building=false;
    width=1280;
    height=720;
    readonly hint:Pose;
    constructor(private root:Node, readonly state:Homestead, prefabs:Prefab[],private buildAngle:number,private buildMargin:number) {
        const scene=root.scene!;
        this.hint=pose(scene.getChildByName('Layout')!.getChildByName('PotHint')!);
        this.camera=scene.getChildByName('Camera')!.getComponent(Camera)!;
        const c=this.camera;
        this.base={position:c.node.position.clone(),angles:c.node.eulerAngles.clone(),fov:c.fov};
        for(const p of prefabs)this.models[p.name]=p;
        scene.walk(n=>{ if(n.name==='Blades')this.blades.push({node:n,base:n.eulerAngles.clone()}); });
        this.pet=this.spawn('Buddy');
        this.body=this.pet.getChildByName('Body')!;
        for(const part of this.body.children)this.parts[part.name]=part;
        this.sync();
        this.look();
        this.update(0);
    }
    private spawn(key:string) {
        const n=instantiate(this.models[key]);
        n.parent=this.root;
        return n;
    }
    sync(){
        const s=this.state;
        const add=(kind:Kind,item:Pose|null,index=0)=>{
            if(!item)return;
            let unit=this.units.find(u=>u.item===item);
            if(!unit) {
                unit={node:this.spawn(names[kind]),item,kind,index};
                this.units.push(unit);
            }
            applyPose(unit.node,item);
        };
        add('inn',s.inn);add('stall',s.stall);add('pot',s.pot);
        s.fields.forEach((f,i)=>add('field',f,i));
        this.refresh();
    }
    private field(n:Node,f?:Field) {
        const stage=f?.stage||'bare';
        const wet=stage==='ripe'||stage==='growing';
        n.getChildByName('Damp')!.active=wet;
        n.getChildByName('Soil')!.active=!wet;
        n.getChildByName('Seedlings')!.active=stage==='dry';
        n.getChildByName('Dots')!.active=stage!=='bare';
        const crop=n.getChildByName('Carrots')!;
        crop.active=wet;
        const v=stage==='growing' ? 1-f!.left/GROW : 1;
        if(!this.baseScales.has(crop))this.baseScales.set(crop,crop.scale.clone());
        const base=this.baseScales.get(crop)!;
        crop.setScale(base.x*(.51+.49*v),base.y*(.3+.7*v),base.z*(.51+.49*v));
    }
    refresh(){
        for(const u of this.units) {
            if(u.kind==='field')this.field(u.node,u.item as Field);
            if(u.kind==='pot')u.node.getChildByName('Soup')!.active=this.state.target;
        }
    }
    preview(sel:Selection|null) {
        if(this.hidden)this.hidden.active=true;
        if(this.ghost){this.ghost.active=false; this.ghost.destroy();}
        this.hidden=this.ghost=null;
        if(!sel)return;
        const u=this.units.find(v=>v.kind===sel.kind&&v.index===sel.index);
        if(u){this.hidden=u.node;this.hidden.active=false;}
        this.ghost=this.spawn(names[sel.kind]);
        if(sel.kind==='field')this.field(this.ghost,u?.item as Field);
        this.move(sel.pose);
    }
    move(p:Pose) { if(this.ghost)applyPose(this.ghost,p,.08); }
    hit(pos:Place) {
        return this.units.find(u=>{
            const {w,d}=this.state.footprint(u.kind,u.item.yaw);
            return Math.abs(pos.x-u.item.x)<w*.5 && Math.abs(pos.z-u.item.z)<d*.5;
        });
    }
    resize(w:number,h:number) {
        this.width=w;this.height=h;this.look();
    }
    setBuild(on:boolean){
        this.building=on;
        this.pet.active=!on;
        this.look();
    }
    private look(){
        const c=this.camera, a=this.width/this.height;
        if(this.building){
            const b=this.state.bounds;
            const angle=this.buildAngle;
            c.projection=Camera.ProjectionType.ORTHO;
            c.orthoHeight=this.buildMargin*Math.max((b.maxZ-b.minZ)*.83,(b.maxX-b.minX)/a*.615);
            c.node.setPosition((b.minX+b.maxX)*.5,17,(b.minZ+b.maxZ)*.5+17/Math.tan(angle*rad)+.22);
            c.node.setRotationFromEuler(-angle,0,0);
        }else{
            c.projection=Camera.ProjectionType.PERSPECTIVE;
            c.node.setRotationFromEuler(this.base.angles);
            const p=this.base.position;
            c.node.setPosition(p.x+this.panX,p.y,p.z+this.panZ);
            c.fov=Math.atan(Math.tan(this.base.fov*rad/2)*Math.max(1,1.48/a)/this.zoom)*2/rad;
        }
        c.camera?.update(true);
    }
    project(x:number,y:number,z:number) {
        const pt=this.camera.worldToScreen(this.vec.set(x,y,z));
        const size=screen.windowSize;
        return {x:this.width*pt.x/size.width,y:this.height*(1-pt.y/size.height)};
    }
    ground(x:number,y:number,h=0):Place {
        const size=screen.windowSize;
        this.camera.screenPointToRay(x*size.width/this.width,(1-y/this.height)*size.height,this.pointer);
        const {o,d}=this.pointer,t=(h-o.y)/d.y;
        return {x:o.x+d.x*t,z:o.z+d.z*t};
    }
    adjust(factor:number) {if(!this.building)this.desired=Math.min(1.72,Math.max(.93,this.desired*factor));}
    home(){this.desired=1;this.panX=this.panZ=0;this.look();}
    pan(dx:number,dy:number) {
        const k=12/(this.zoom*this.height);
        this.panX=Math.min(3.6,Math.max(-3.6,this.panX-k*dx));
        this.panZ=Math.min(2.85,Math.max(-2.85,this.panZ-k*dy*1.75));
        this.look();
    }
    cheer(){this.bounce=1;}

    update(dt:number) {
        this.t+=dt;
        const t=this.t,s=this.state;
        if(!this.building && Math.abs(this.zoom-this.desired)>.0005){
            this.zoom+=(this.desired-this.zoom)*Math.min(1,dt*11);this.look();
        }
        for(const {node,base} of this.blades)node.setRotationFromEuler(base.x,base.y,base.z-t*24);
        if(this.building) return;
        this.refresh();
        let lift=0;
        for(const f of s.fields){
            const edge=Math.max(Math.abs(s.pet.x-f.x),Math.abs(s.pet.z-f.z));
            lift=Math.max(lift,Math.min(1,(1.32-edge)*5)*.22);
        }
        const p=s.pet, m=this.parts, step=p.moving?Math.sin(t*16):0;
        this.heading+=((p.yaw-this.heading+540)%360-180)*Math.min(1,dt*11);
        this.pet.setPosition(p.x,lift,p.z);
        this.pet.setRotationFromEuler(0,this.heading,0);
 
        
        this.bounce=Math.max(0,this.bounce-1.7*dt);
        const work=s.job && !p.moving;
        const hop=Math.abs(step)*.098+Math.sin(this.bounce*Math.PI)*.44;
        const breath=Math.sin(t*3.6);
        this.body.setPosition(0,hop+.015,0);
        this.body.setScale(1,1+breath*.022,1);
        this.body.setRotationFromEuler(work?8*Math.sin(t*19):0,0,-step*4+breath*1.5);
        const blink=Math.min(1,.03+Math.abs(t%3.6-2.28)*12);
        m.eyes.setScale(1,blink,1);m.eyes.setPosition(0,1.058*(1-blink),.017*(1-blink));
        const sway=5*Math.sin(t*4)+step*10;
        m.sprout.setRotationFromEuler(0,0,sway);
        m.sprout.setPosition(1.347*Math.sin(sway*rad),1.347*(1-Math.cos(sway*rad)),0);
        for(const a of [-1,1]){
            const l=a===1?'R':'L', movement=a*step;
            m['foot'+l].setPosition(0,.1*Math.max(0,movement),movement*.148);
            const angle=(work ? .54+.35*Math.cos(t*21) : .34*movement)+.07*breath;
            m['arm'+l].setRotationFromEuler(-angle/rad,0,0);
            m['arm'+l].setPosition(0,.51*(1-Math.cos(angle)),.51*Math.sin(angle));
        }
        m.tail.setPosition(.06*Math.sin(t*6),.04*breath,0);
    }
}
