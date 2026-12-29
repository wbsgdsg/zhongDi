import { game } from 'cc';
import { actions, BAIT, COST, Gain, Kind, Place, PRICE, Tool } from './Homestead';
import { World } from './World';
import { Placement } from './Placement';
import { icon } from './Icons';
import { skin } from './Skin';

const button=(key:string,text:string,css='action plate',aria='')=>'<button data-do="'+key+'" class="'+css+'"'+(aria?' aria-label="'+aria+'"':'')+'>'+text+'</button>';
const circle=(k:string,pic:string,tip:string)=>button(k,icon(pic),'round',tip);
const tool=(k:string,t:string)=>button(k,icon(k)+t,'tool');
const choice=(k:string,t:string)=>button(k,t,'action green');
const near=(a:number,b:number,d:number)=>Math.abs(a-b)<d;

export class Hud {
    private root=document.createElement('div');
    private plane:HTMLElement;
    private placement:Placement;
    private task:HTMLElement;
    private modal:HTMLElement;
    private notices:HTMLElement;
    private timer=0;
    private portraitMode=false;
    private observer:ResizeObserver;
    private pointers=new Map<number,{x:number,y:number}>();
    private dragged=false;
    private last='';
    private markerState='';
    private modalKey='';
    private pins:Array<{node:HTMLElement,p:Place,h:number}>=[];
    private get s(){return this.w.state;}
    get frozen(){return this.portraitMode||this.w.building||!!this.modalKey;}
    private find<T extends HTMLElement=HTMLElement>(cls:string){return this.root.querySelector<T>(cls)!;}

    constructor(private w:World,private portrait:string, private save:()=>void,private reset:()=>void) {
        const root=this.root;
        root.id='farm';
        const flowers=Array.from({length:14},(_,i)=>'<i style="left:'+(3+i*37%94)+'%;top:'+(17+i*71%70)+'%;animation-delay:-'+i*.42+'s"></i>').join('');
        root.innerHTML='<style>'+skin+'</style><div class="plane">'+
        '<div class="sprinkles">'+flowers+'</div><canvas class="grid" hidden></canvas><div class="marks"></div>'+
        '<div class="top">'+button('inn','<span class="avatar"><img src="'+portrait+'"></span><strong>芽爪农场</strong><small></small>','badge plate')+
        '<div class="right">'+button('sell',icon('carrot')+'<span id="carrots">0</span>','counter plate','胡萝卜库存与售卖')+
        button('account',icon('coin')+'<span id="money">0</span>','counter plate','金币收支')+circle('settings','gear','设置与玩法')+'</div></div>'+
        button('quest','','quest plate')+
        '<div class="belt">'+tool('sow','播种')+tool('water','浇水')+tool('harvest','收获')+tool('lure','诱捕')+tool('sell','出售')+tool('build','建造')+'</div>'+
        '<div class="zoom">'+circle('minus','minus','缩小')+circle('home','focus','镜头归位')+circle('plus','plus','放大')+'</div>'+
        '<div class="choice" hidden></div><div class="hint" hidden></div><div class="notice" hidden></div><div class="veil" hidden></div></div>'+
        '<div class="turn" hidden><img src="'+portrait+'"><b>请横屏游玩</b><span>将设备横过来，继续照顾农场</span></div>';
        const canvas=game.canvas as HTMLCanvasElement;
        const host=canvas.parentElement!;
        host.style.position='relative';
        host.appendChild(root);
        this.plane=this.find('.plane');this.modal=this.find('.veil');
        this.task=this.find('.quest');this.notices=this.find('.notice');
        this.placement=new Placement(w,this.plane,this.notify,this.save);
        this.observer=new ResizeObserver(this.resize);
        this.observer.observe(canvas);
        this.resize();
        // After a drag, mobile Chrome can drop the next synthesized click. Handle
        // touch releases directly and ignore their delayed compatibility clicks.
        let held: {id:number,button:HTMLButtonElement,x:number,y:number}|null=null;
        let lastTouch=-Infinity;
        root.addEventListener('pointerdown',e=>{
            const b=(e.target as Element).closest('button');
            if(e.pointerType==='touch' && e.isPrimary && b && !b.disabled)
                held={id:e.pointerId,button:b,x:e.clientX,y:e.clientY};
        });
        root.addEventListener('pointercancel',()=>{held=null;});
        root.addEventListener('pointerup',e=>{
            if(!held || e.pointerId!==held.id)return;
            const {button:b,x,y}=held;
            held=null;
            lastTouch=performance.now();
            if(b.isConnected && !b.disabled && b.dataset.do &&
                Math.hypot(x-e.clientX,y-e.clientY)<18)this.handle(b.dataset.do);
        });
        root.addEventListener('click',e=>{
            if(e.detail>0 && performance.now()-lastTouch<480)return;
            const el=e.target as HTMLElement;
            if(el===this.modal){this.close();return;}
            const key=el.closest<HTMLElement>('button')?.dataset.do;
            if(key)this.handle(key);
        });
        root.addEventListener('pointerdown',this.down);
        root.addEventListener('pointermove',this.drag);
        root.addEventListener('pointerup',this.up);
        root.addEventListener('pointercancel',e=>this.pointers.delete(e.pointerId));
        root.addEventListener('wheel',e=>{
            e.preventDefault();
            if(!this.frozen)w.adjust(e.deltaY<0?1.12:.89);
        },{passive:false});
        root.oncontextmenu=e=>{e.preventDefault();if(w.building)this.handle('cancel');};
        window.addEventListener('keydown',this.key);
        this.s.emit=this.reward;
        this.update(0);
    }
    destroy(){
        this.observer.disconnect();this.root.remove();
        window.removeEventListener('keydown',this.key);
    }
    private resize=()=>{
        const cw=this.root.clientWidth,ch=this.root.clientHeight;
        if(!cw||!ch)return;
        this.portraitMode=cw<ch;
        this.find('.turn').hidden=!this.portraitMode;
        this.plane.hidden=this.portraitMode;
        if(this.portraitMode)return;
        const scale=Math.min(cw/1060,ch/529,Math.max(1,cw/1240));
        const width=cw/scale,height=ch/scale;
        Object.assign(this.plane.style,{width:width+'px',height:height+'px',transform:'scale('+scale+')'});
        this.w.resize(width,height);
        this.placement.draw();
    }
    private coords(e:PointerEvent){
        const box=this.root.getBoundingClientRect();
        if(box.height>box.width && this.w.width>this.w.height) {
            return {x:(e.clientY-box.top)*this.w.width/box.height,y:(box.right-e.clientX)*this.w.height/box.width};
        }
        return {x:(e.clientX-box.left)*this.w.width/box.width,y:(e.clientY-box.top)*this.w.height/box.height};
    }
    private key=(e:KeyboardEvent)=>{
        if(this.portraitMode||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
        const k=e.key.toLowerCase();
        if(k==='escape')this.handle(this.w.building?'cancel':'close');
        else if(!this.modalKey) {
            if(this.w.building){
                if(k==='r')this.handle('rotate');
                if(k==='enter'&&this.placement.selection){e.preventDefault();this.handle('confirm');}
            } else if(k==='b')this.handle('build');
            else if(/^[1-6]$/.test(k))this.handle(['sow','water','harvest','lure','sell','build'][+k-1]);
        }
    }
    private down=(e:PointerEvent)=>{
        if(this.portraitMode||this.modalKey||e.button!==0||(e.target as Element).closest('button'))return;
        this.root.setPointerCapture(e.pointerId);
        const p=this.coords(e);
        this.pointers.set(e.pointerId,p);
        this.dragged=this.pointers.size>1;
        if(this.w.building&&!this.placement.selection){
            const item=this.w.hit(this.w.ground(p.x,p.y));
            if(item){this.placement.pick(item.kind,item.index);this.dragged=true;}
        }
    }
    private drag=(e:PointerEvent)=>{
        const old=this.pointers.get(e.pointerId);
        if(!old)return;
        const p=this.coords(e),dx=p.x-old.x,dy=p.y-old.y;
        if(!this.dragged&&Math.hypot(dx,dy)<5)return;
        this.dragged=true;
        if(this.w.building){
            if(this.placement.selection)this.placement.move(this.w.ground(p.x,p.y));
        } else if(this.pointers.size===2) {
            const other=Array.from(this.pointers.values()).find(pt=>pt!==old)!;
            this.w.adjust(Math.hypot(p.x-other.x,p.y-other.y)/Math.max(1,Math.hypot(old.x-other.x,old.y-other.y)));
        } else this.w.pan(dx,dy);
        this.pointers.set(e.pointerId,p);
    }
    private up=(e:PointerEvent)=>{
        if(!this.pointers.delete(e.pointerId)||this.dragged)return;
        const {x,y}=this.coords(e),w=this.w,s=this.s;
        if(w.building) {
            if(this.placement.selection)this.placement.move(w.ground(x,y));
            else this.notify('先选下方的设施，或点已有设施移动');
            return;
        }
        const pet=w.project(s.pet.x,1,s.pet.z);
        if(Math.hypot(x-pet.x,y-pet.y)<42){this.w.cheer();this.handle('buddy');return;}
        const at=w.hit(w.ground(x,y,.2));
        if(at){this.handle(at.kind==='field'?'plot'+at.index:at.kind);return;}
        for(const [p,h,d,action] of [[s.inn,2.5,1.55,'inn'],[s.pot,1,1.15,'pot'],[s.stall,1.2,1.5,'sell']] as [Place|null,number,number,string][]) {
            if(!p)continue;
            const a=w.project(p.x,h,p.z),b=w.project(p.x+d,h,p.z);
            if(near(x,a.x,b.x-a.x)&&near(y,a.y,(b.x-a.x)*.84)){this.handle(action);break;}
        }
    }

    private notify=(message:string)=>{
        if(!message)return;
        this.timer=2;
        this.notices.hidden=false;this.notices.textContent=message;
    }
    private reward=(g:Gain)=>{
        this.save();
        if(g.kind==='arrived'){this.notify('芽豆来啦！点击邀请它入住');return;}
        if(g.kind==='leave'){this.notify('芽豆离开了，可以重新煮汤');return;}
        const s=this.s,point=s.fields[g.at]|| (g.kind==='sell'?s.stall:s.pet);
        const pos=this.w.project(point.x,1.1,point.z);
        if(g.at>=0||g.kind==='friend'){
            for(let i=0;i<9;i++){
                const bit=document.createElement('i');
                bit.className='bit '+g.kind;
                const spread=(i-4)*12;
                bit.style.left=(pos.x+spread*.27)+'px';
                bit.style.top=(pos.y+20)+'px';
                bit.style.setProperty('--x',spread+'px');
                bit.style.setProperty('--y',(g.kind==='water'?36:-(i*37%35+37))+'px');
                bit.style.animationDelay=i*.022+'s';
                bit.onanimationend=()=>bit.remove();
                this.plane.appendChild(bit);
            }
        }
        const bubble=document.createElement('div');
        const txt={sow:g.n?'−1':'赠种',water:'已浇水',harvest:'+'+g.n,sell:'+'+g.n,friend:'芽豆入住啦'}[g.kind];
        const pic={sow:'coin',water:'drop',harvest:'carrot',sell:'coin',friend:'heart'}[g.kind];
        bubble.innerHTML=icon(pic)+txt;
        bubble.className='reward';bubble.style.left=pos.x+'px';bubble.style.top=pos.y+'px';
        bubble.onanimationend=()=>bubble.remove();this.plane.appendChild(bubble);
        if(g.auto||g.kind==='friend')this.w.cheer();
    }
    private close(){this.modal.hidden=true;this.modalKey='';}
    private show(key:string) {
        this.timer=0;
        this.notices.hidden=true;
        const s=this.s;
        const hero=(k:string)=>'<span class="hero">'+(k==='pet'?'<img src="'+this.portrait+'">':icon(k))+'</span>';
        const stat=(k:string,txt:string)=>'<div class="stat">'+icon(k)+txt+'</div>';
        const move=(k:string)=>button('move-'+k,'移动位置');
        let title='',body='',opts='';
        switch(key){
            case 'settings':
                title='农场手册';
                body='<p>点田块就能播种、浇水或收获。每次播种花 1 金币，浇水后 9 秒成熟。</p><p>点「建造」可放置设施，点已有设施可搬家。拖动画面移动镜头，双指或滚轮缩放。</p><p>进度自动保存在当前浏览器。</p>';
                opts=button('reset','重新开局')+choice('close','继续游戏');break;
            case 'reset':
                title='重新开局？';body='<p>将清除这台设备上本存档的建筑、伙伴与金币，恢复场景里的初始布局。</p>';
                opts=button('close','取消')+choice('restart','确认重开');break;
            case 'sell':
                title='售卖台';body=hero('sell')+stat('carrot','库存 '+s.carrots+' 根')+'<p>每根胡萝卜可卖 '+PRICE+' 金币。<br>煮一锅诱捕浓汤需要留出 '+BAIT+' 根。</p>';
                opts=move('stall')+(s.carrots?choice('sell-all','卖出全部 · +'+s.carrots*PRICE):choice('close','去收获'));break;
            case 'account':
                title='农场账本';body=hero('coin')+stat('coin','持有 '+s.coins+' 金币')+'<p>累计售卖收入 '+s.earned+' 金币<br>每块新田 '+COST.field+' 金币，每个诱捕器 '+COST.pot+' 金币</p>';
                opts=button('sell','去出售')+choice('build','去建造');break;
            case 'inn':case 'buddy':
                title=s.hired?'芽豆 · 全能帮手':key==='inn'?'芽爪旅馆':'野生的芽豆';
                body=hero('pet');
                if(s.hired){
                    body+=stat('heart',s.next+' · 已工作 '+s.workCount+' 次')+'<p>自动播种、浇水和收获。库存达到 6 根后，芽豆会去售卖台卖出多余的胡萝卜，留下 2 根。</p>';
                    opts=move('inn')+choice('pause',s.paused?'开始工作':'休息一下');
                }else{
                    body+='<p>旅馆还有一张空床。芽豆喜欢胡萝卜浓汤，邀请它入住后，它会帮你照料农田和出售收成。</p>';
                    opts=move('inn')+choice('lure',s.pot?'查看诱捕器':'建造诱捕器');
                }
                break;
            case 'lure':
                title='胡萝卜浓汤';body=hero('lure')+stat('carrot',s.carrots+' / '+BAIT)+'<p>用 4 根胡萝卜煮汤，吸引野生的芽豆。<br>它会在诱捕器旁停留 60 秒。</p>';
                opts=move('pot')+(s.carrots>=BAIT?choice('cook','煮汤诱捕'):choice('close','去收获'));break;
            case 'invite':
                title='芽豆想加入农场';body=hero('pet')+'<p>全能型 · 播种、浇水、收获和出售<br>可入住芽爪旅馆，还剩 '+Math.ceil(s.timer)+' 秒。</p>';
                opts=button('close','再等等')+choice('hire','邀请入住');break;
        }
        this.modal.hidden=false;this.modalKey=key;
        this.modal.innerHTML='<div role="dialog" aria-label="'+title+'" class="dialog">'+button('close',icon('close'),'round close','关闭')+'<h2>'+title+'</h2>'+body+'<div class="opts">'+opts+'</div></div>';
    }

    private handle(key:string){
        const s=this.s,w=this.w;
        if(w.building){
            this.placement.handle(key);
            this.update(0);return;
        }
        this.close();
        if(key==='quest'){
            if(s.hired)key='buddy';
            else if(s.target||s.carrots>=BAIT)key='lure';
            else key=s.fields.some(f=>f.stage==='ripe')?'harvest':s.fields.some(f=>f.stage==='dry')?'water':s.fields.some(f=>f.stage==='bare')?'sow':'growing';
        }
        if(key==='pot')key='lure';
        if(key==='stall')key='sell';
        if(key==='lure'){
            if(!s.pot)key='new-pot';
            else if(s.hired)key='buddy';
            else if(s.phase==='cooking')key='cooking';
            else if(s.phase==='visiting')key='invite';
        }
        if(key==='sell'&&!s.stall)key='new-stall';
        if(key.startsWith('plot')){
            const i=Number(key.slice(4)),f=s.fields[i],tool=actions[f.stage];
            if(tool)this.notify(s.act(tool,i));
            else this.notify('还有 '+Math.ceil(f.left)+' 秒成熟');
        }else if(key.startsWith('move-')||key.startsWith('new-')){
            this.placement.enter(key.split('-')[1] as Kind,key.startsWith('move-')?0:-1);
        }else switch(key){
            case 'sow':case 'water':case 'harvest':this.notify(s.act(key as Tool));break;
            case 'build':this.placement.enter();break;
            case 'plus':w.adjust(1.21);break;
            case 'minus':w.adjust(.82);break;
            case 'home':w.home();break;
            case 'growing':this.notify('萝卜正在长大，等一会儿就能收获');break;
            case 'cooking':this.notify('浓汤飘香，芽豆马上就到');break;
            case 'sell-all':this.notify(s.sell(s.carrots));break;
            case 'cook':this.notify(s.lure()||'浓汤做好了，等芽豆来尝尝吧');break;
            case 'hire':s.invite();break;
            case 'pause':s.toggle();this.notify(s.paused?'芽豆去休息了':'芽豆开工啦');break;
            case 'restart':this.reset();return;
            case 'close':return;
            default:this.show(key);
        }
        this.save();
        this.update(0);
    }

    update(dt:number) {
        const s=this.s,w=this.w;
        if(this.timer>0 && (this.timer-=dt)<=0)this.notices.hidden=true;
        const task=s.hired?['heart','芽豆 · '+s.next,'已完成 '+s.workCount+' 次工作']:
            s.phase==='visiting'?['heart','邀请芽豆入住','还剩 '+Math.ceil(s.timer)+' 秒']:
            s.phase==='cooking'?['lure','等待芽豆到来','浓汤飘香 · '+Math.ceil(s.timer)+' 秒']:
            s.carrots<BAIT?['carrot','收集胡萝卜','准备浓汤  <em>'+s.carrots+' / '+BAIT+'</em>']:
            !s.pot?['build','放置诱捕器','选择空地 · '+COST.pot+' 金币']:['lure','煮汤吸引芽豆','胡萝卜已备齐'];
        const k=[w.building,s.coins,s.carrots,s.phase,...task].join('|');
        if(this.last!==k){
            this.last=k;
            if(w.building)this.root.querySelectorAll('.bit,.reward').forEach(n=>n.remove());
            this.task.innerHTML=icon(task[0])+'<span><b>'+task[1]+'</b><small>'+task[2]+'</small></span>';
            this.find('#money').textContent=String(s.coins);
            this.find('#carrots').textContent=String(s.carrots);
            this.find('.badge small').textContent='伙伴  '+(s.hired?'1':'0')+' / 1';
            for(const cls of ['.marks','.quest','.belt','.zoom','.sprinkles'])this.find(cls).hidden=w.building;
            for(const btn of Array.from(this.root.querySelectorAll<HTMLButtonElement>('.top button')))btn.disabled=w.building;
        }
        if(w.building)return;
        const ms=s.fields.map(f=>f.stage==='growing'?Math.ceil(f.left):f.stage).join(',')+s.phase+!!s.pot+!!s.stall+!!w.hit(w.hint);
        if(ms!==this.markerState){
            this.markerState=ms;this.pins=[];
            const marks=this.find('.marks');
            marks.innerHTML='';
            const pin=(key:string,p:Place,h:number,pic:string,label:string,text='',special='')=>{
                const span='<span class="pin '+special+(text&&pic?' help':text?' compact':'')+'">'+(pic?icon(pic):'')+(text?'<span>'+text+'</span>':'')+'</span>';
                marks.insertAdjacentHTML('beforeend',button(key,span,'marker'+(text&&pic?' wide':''),label));
                this.pins.push({node:marks.lastElementChild as HTMLElement,p,h});
            };
            s.fields.forEach((f,i)=>{
                if(f.stage==='dry')pin('plot'+i,f,1.03,'drop','浇水');
                if(f.stage==='growing')pin('plot'+i,f,1.14,'','查看成熟时间',Math.ceil(f.left)+' 秒');
            });
            if(s.stall)pin('sell',s.stall,2.03,'coin','售卖台');
            if(!s.pot && !w.hit(w.hint))pin('new-pot',{x:w.hint.x+.6,z:w.hint.z},.55,'build','放置诱捕器','诱捕器','hot');
            else if(s.pot&&!s.hired)pin('lure',s.pot,2.14,s.target?'heart':'lure','诱捕器',s.phase==='visiting'?'邀请':'','hot');
        }
        for(const {node,p,h} of this.pins){
            const point=w.project(p.x,h,p.z);
            node.style.left=point.x+'px';node.style.top=point.y+'px';
        }
    }
}
