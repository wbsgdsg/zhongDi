import { _decorator, Component, JsonAsset, Prefab, resources } from 'cc';
import { layoutOf, World } from './World';
import { Homestead, SAVE } from './Homestead';
import { Hud } from './Hud';

@_decorator.ccclass('Farm')
export default class Farm extends Component {
    @_decorator.property({displayName:'建造镜头俯角', min:50, max:85, step:1, slide:true})
    buildAngle=66;

    @_decorator.property({displayName:'建造视野留白', min:1, max:1.35, step:.01, slide:true})
    buildMargin=1;

    private world?:World;
    private hud?:Hud;
    private tick=0;
    private failedSave=false;
    private resetGame=false;
    private save=()=>{
        if(!this.world||this.resetGame)return;
        try {localStorage.setItem(SAVE,this.world.state.save());}
        catch(error) {
            if(!this.failedSave)console.warn('无法写入本地存档',error);
            this.failedSave=true;
        }
    }
    private restart=()=>{
        this.resetGame=true;
        try{localStorage.removeItem(SAVE);}catch{}
        location.reload();
    }
    start(){
        let raw:string|null=null;
        try {raw=localStorage.getItem(SAVE);}catch{}
        const model=Homestead.load(raw,layoutOf(this.node.scene!));
        resources.loadDir('prefabs', Prefab, (err,templates)=>{
            if(err)throw err;
            if(!this.isValid)return;
            resources.load('portrait',JsonAsset,(error,portrait)=>{
                if(error)throw error;
                if(!this.isValid)return;
                this.world=new World(this.node,model,templates,this.buildAngle,this.buildMargin);
                this.hud=new Hud(this.world,portrait.json!.src,this.save,this.restart);
                window.addEventListener('pagehide',this.save);
                document.addEventListener('visibilitychange',this.save);
            });
        });
    }
    update(delta:number){
        if(!this.world||!this.hud)return;
        const dt=Math.min(.16,delta);
        if(!this.hud.frozen){
            this.world.state.update(dt);
            this.tick+=dt;
            if(this.tick>=1){this.tick=0;this.save();}
        }
        this.world.update(dt);
        this.hud.update(dt);
    }
    onDestroy(){
        this.save();
        this.hud?.destroy();
        window.removeEventListener('pagehide',this.save);
        document.removeEventListener('visibilitychange',this.save);
    }
}
