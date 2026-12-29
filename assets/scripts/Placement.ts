import { COST, Kind, LIMIT, Place, Pose, snap } from './Homestead';
import { Selection, World } from './World';
import { icon } from './Icons';

const title={pot:'诱捕器',field:'田地',inn:'旅馆',stall:'售卖台'};
const image={pot:'lure',field:'field',inn:'home',stall:'sell'};
export class Placement {
    selection:Selection|null=null;
    private grid:HTMLCanvasElement;
    private menu:HTMLElement;
    private hint:HTMLElement;
    private autoExit=false;
    private get s(){return this.w.state;}
    constructor(private w:World, plane:HTMLElement, private notify:(msg:string)=>void,private save:()=>void) {
        this.grid=plane.querySelector('.grid')!;
        this.menu=plane.querySelector('.choice')!;
        this.hint=plane.querySelector('.hint')!;
    }
    enter(place?:Kind,index=-1) {
        this.autoExit=!!place;
        this.w.setBuild(true);
        this.grid.hidden=this.menu.hidden=this.hint.hidden=false;
        this.reset();
        if(place)this.pick(place,index);
    }
    leave(){
        this.w.preview(null);this.selection=null;
        this.grid.hidden=this.menu.hidden=this.hint.hidden=true;
        this.w.setBuild(false);
    }
    private reset(){
        this.w.preview(null);
        this.selection=null;
        const item=(k:Kind,info:string)=>'<button class="tool" data-do="place-'+k+'">'+icon(image[k])+'<span>'+title[k]+'<small>'+info+'</small></span></button>';
        this.menu.innerHTML=item('field',COST.field+' 金币 · '+this.s.fields.length+'/'+LIMIT.field)+item('pot',this.s.pot?'移动位置':COST.pot+' 金币')+
            item('stall',this.s.stall?'移动位置':'免费')+'<button class="action green" data-do="done">完成</button>';
        this.hint.textContent='选择下方设施新建，或点场内设施移动';
        this.hint.classList.remove('bad');
        this.draw();
    }
    private candidate(k:Kind) {
        const w=this.w,s=this.s,b=s.bounds;
        const p={...w.hint};
        if(k==='pot' && !s.check(k,p))return p;
        const {w:width,d:depth}=s.footprint(k,0);
        const candidates:Pose[]=[];
        for(let z=b.minZ+depth/2;z<=b.maxZ-depth/2+.001;z+=.6) {
            for(let x=b.minX+width/2;x<=b.maxX-width/2+.001;x+=.6) {
                const target={x:snap(x),z:snap(z),yaw:0};
                if(!s.check(k,target))candidates.push(target);
            }
        }
        const dist=(p:Pose)=>Math.hypot(p.x,p.z-1.2);
        candidates.sort((a,b)=>dist(a)-dist(b));
        return candidates[0] || p;
    }
    pick(kind:Kind,index=-1) {
        const s=this.s, existing=kind==='field'?s.fields[index]:s[kind];
        if(existing && kind!=='field')index=0;
        if(index===-1 && (s.coins<COST[kind]||kind==='field'&&s.fields.length>=LIMIT.field)) {
            this.notify(s.check(kind,this.w.hint));
            return;
        }
        const pose=existing?{x:existing.x,z:existing.z,yaw:existing.yaw}:this.candidate(kind);
        this.selection={kind,index,pose};
        this.w.preview(this.selection);
        const action=(key:string,pic:string,label:string,color:string)=>'<button class="action '+color+'" data-do="'+key+'">'+icon(pic)+label+'</button>';
        this.menu.innerHTML=action('cancel','close','取消','plate')+action('rotate','rotate','旋转','gold')+
            action('confirm','check',index<0?'放置 · '+COST[kind]+' 金币':'确认移动','green');
        this.draw();
    }
    move(pos:Place) {
        const sel=this.selection;
        if(!sel)return;
        const p=sel.pose;
        p.x=snap(pos.x);p.z=snap(pos.z);
        this.w.move(p);this.draw();
    }
    handle(key:string) {
        const sel=this.selection;
        if(key==='done')this.leave();
        if(key==='cancel') {
            if(this.autoExit||!sel)this.leave();else this.reset();
        }
        if(key.startsWith('place-'))this.pick(key.slice(6) as Kind);
        if(!sel)return;
        if(key==='rotate'){
            sel.pose.yaw=(sel.pose.yaw+90)%360;
            this.w.move(sel.pose);this.draw();
        }
        if(key==='confirm') {
            const issue=this.s.place(sel.kind,sel.pose,sel.index);
            if(issue){this.notify(issue);return;}
            this.save();
            this.w.sync();
            this.notify(title[sel.kind]+(sel.index<0?'已放置':'已移动'));
            if(this.autoExit)this.leave();else this.reset();
        }
    }
    draw() {
        if(!this.w.building)return;
        const w=this.w,b=this.s.bounds,c=this.grid;
        const dpr=Math.min(2,window.devicePixelRatio||1);
        const width=Math.round(w.width*dpr),height=Math.round(w.height*dpr);
        if(c.width!==width||c.height!==height){c.width=width;c.height=height;}
        const ctx=c.getContext('2d')!;
        ctx.setTransform(dpr,0,0,dpr,0,0);
        ctx.clearRect(0,0,w.width,w.height);
        const min=w.project(b.minX,0,b.minZ), max=w.project(b.maxX,0,b.maxZ);
        const W=max.x-min.x,H=max.y-min.y;
        ctx.fillStyle='rgba(13,41,38,.32)';
        ctx.beginPath();ctx.rect(0,0,w.width,w.height);ctx.rect(min.x,min.y,W,H);ctx.fill('evenodd');
        ctx.strokeStyle='#fffbc7';ctx.lineWidth=3;
        ctx.strokeRect(min.x,min.y,W,H);
        ctx.beginPath();
        for(let x=b.minX+.6;x<b.maxX-.001;x+=.6) {
            const u=w.project(x,0,0).x;
            ctx.moveTo(u,min.y);ctx.lineTo(u,max.y);
        }
        for(let z=b.minZ+.6;z<b.maxZ-.001;z+=.6){
            const v=w.project(0,0,z).y;
            ctx.moveTo(min.x,v);ctx.lineTo(max.x,v);
        }
        ctx.strokeStyle='#fcfff09a';ctx.lineWidth=1.15;ctx.stroke();
        const sel=this.selection;
        if(!sel)return;
        const {kind,pose:p,index}=sel;
        const issue=this.s.check(kind,p,index);
        this.hint.textContent=issue || (index<0?'建造':'移动')+title[kind]+'  ·  点选或拖动到空地';
        this.hint.classList.toggle('bad',!!issue);
        this.menu.querySelector('button[data-do="confirm"]')!.toggleAttribute('disabled',!!issue);
        const {w:ww,d}=this.s.footprint(kind,p.yaw);
        const a=w.project(p.x-ww/2,0,p.z-d/2),e=w.project(p.x+ww/2,0,p.z+d/2);
        ctx.fillStyle=issue?'#f434354d':'#00ea8b42';
        ctx.strokeStyle=issue?'#ff5246':'#66ff8c';
        ctx.lineWidth=4;
        ctx.fillRect(a.x,a.y,e.x-a.x,e.y-a.y);ctx.strokeRect(a.x,a.y,e.x-a.x,e.y-a.y);
        ctx.translate((a.x+e.x)/2,(a.y+e.y)/2);
        ctx.rotate(-p.yaw*Math.PI/180);
        const edge=(p.yaw%180?e.x-a.x:e.y-a.y)*.5;
        ctx.beginPath();ctx.moveTo(-12,edge-12);ctx.lineTo(0,edge+2);ctx.lineTo(12,edge-12);ctx.closePath();ctx.fillStyle='white';ctx.stroke();ctx.fill();
    }
}
