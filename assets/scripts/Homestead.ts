// Pure simulation. All times are active play seconds.
export type Stage = 'bare' | 'dry' | 'growing' | 'ripe';
export type Tool = 'sow' | 'water' | 'harvest' | 'sell';
export type Phase = 'wild' | 'cooking' | 'visiting' | 'home';
export type Place = { x: number, z: number };
export type Kind = 'field' | 'pot' | 'stall' | 'inn';
export type Pose = Place & { yaw: number };
export type Field = Pose & { stage: Stage, left: number };
export type Bounds = { minX: number, maxX: number, minZ: number, maxZ: number };
export type SceneLayout = {
    bounds: Bounds, inn: Pose, stall: Pose | null, pot: Pose | null, fields: Pose[], rest: Place
};
export type Job = { tool: Tool, at: number, wait: number } & Place;
export type Gain = { kind: Tool | 'friend' | 'arrived' | 'leave', at: number, n: number, auto: boolean };
export const GROW = 9;
export const PRICE = 3;
export const BAIT = 4;
export const INN = { x: -5.4, z: -.6, yaw: 0 };
export const STALL = { x: -5.4, z: 3.6, yaw: 0 };
export const POT = { x: 4.8, z: -1.2, yaw: 0 };
export const REST = { x: 3.9, z: 2.7 };
export const DEFAULT_LAYOUT: SceneLayout = {
    bounds: { minX: -7.2, maxX: 6, minZ: -2.4, maxZ: 4.8 },
    inn: INN, stall: STALL, pot: null, rest: REST,
    fields: [-2.4, 0, 2.4].map(x => ({x, z:-1.2, yaw:0})),
};
export const COST: Record<Kind,number> = { field:6, pot:8, stall:0, inn:0 };
export const LIMIT: Record<Kind,number> = { field:12, pot:1, stall:1, inn:1 };
const sizes: Record<Kind,number[]> = { field:[2.4,2.4], pot:[2.4,2.4], stall:[3.6,1.2], inn:[3.6,3.6] };
const kinds: Kind[] = ['field', 'pot', 'stall', 'inn'];
const eps = 1e-6;
export function snap(val: number) {
    const ticks = Math.round(val / .6);
    return ticks === 0 ? 0 : ticks * 6 / 10;
}
function pose(p: Pose): Pose { return {x:p.x, z:p.z, yaw:(p.yaw % 360 + 360) % 360}; }
function distance(a: Place, b: Place) { return Math.hypot(a.x-b.x, a.z-b.z); }
function contains(b: Bounds, p: Place) {
    return p.x > b.minX+eps && p.x < b.maxX-eps && p.z > b.minZ+eps && p.z < b.maxZ-eps;
}
export const SAVE = 'sproutpaw.farm.v1';
export const actions: Record<Stage, Tool | ''> = { bare:'sow', dry:'water', growing:'', ripe:'harvest' };
const initial: Stage[] = ['ripe','dry','ripe'];
const cash = (n: number) => Number.isSafeInteger(n) && n >= 0;
export class Homestead {
    readonly bounds: Bounds;
    readonly rest: Place;
    inn: Pose;
    stall: Pose | null;
    pot: Pose | null;
    fields: Field[];
    coins = 30;
    carrots = 0;
    earned = 0;
    workCount = 0;
    phase: Phase = 'wild';
    timer = 0;
    paused = false;
    pet = { ...REST, yaw: -19, moving: false };
    job: Job | null = null;
    emit: (e: Gain) => void = () => {};
    private walls: Bounds[] = [];
    private idle: Place = REST;
    private visitor: Place = REST;
    private destination: Place | null = null;
    private route: Place[] = [];

    constructor(layout: Partial<SceneLayout> = {}) {
        const map = { ...DEFAULT_LAYOUT, ...layout };
        this.bounds = { ...map.bounds };
        this.rest = { ...map.rest };
        this.inn = pose(map.inn);
        this.stall = map.stall && pose(map.stall);
        this.pot = map.pot && pose(map.pot);
        this.fields = map.fields.map((f,i) => ({ ...pose(f), stage:initial[i] || 'bare', left:0 }));
        this.layoutChanged();
        Object.assign(this.pet, this.idle);
    }

    footprint(kind: Kind, yaw: number) {
        const [w,d] = sizes[kind];
        return yaw % 180 ? {w:d,d:w} : {w,d};
    }

    private items(kind: Kind): Pose[] {
        if (kind === 'field') return this.fields;
        const item = this[kind];
        return item ? [item] : [];
    }

    private rect(kind: Kind, p: Pose, margin = 0): Bounds {
        const {w,d} = this.footprint(kind,p.yaw);
        return { minX:p.x-w/2-margin, maxX:p.x+w/2+margin, minZ:p.z-d/2-margin, maxZ:p.z+d/2+margin };
    }

    // index -1 buys a new object. Moves use the existing field index, or 0 for a building.
    check(kind: Kind, p: Pose, index = -1): string {
        if (kinds.indexOf(kind) < 0 || !Number.isInteger(index) || index < -1) return '请选择要放置的建筑';
        const items = this.items(kind);
        if (index >= items.length) return '没有找到要移动的建筑';
        if (index === -1) {
            if (items.length >= LIMIT[kind]) return kind === 'field' ? '田地已达上限' : '已建造，可移动位置';
            if (this.coins < COST[kind]) return '还差 ' + (COST[kind]-this.coins) + ' 金币';
        }
        if (!p || ![p.x,p.z,p.yaw].every(Number.isFinite) || p.yaw % 90 !== 0) return '位置或朝向无效';
        const a = this.rect(kind,p), b = this.bounds;
        if (a.minX < b.minX-eps || a.maxX > b.maxX+eps ||
            a.minZ < b.minZ-eps || a.maxZ > b.maxZ+eps) return '超出建造范围';
        for (const k of kinds) {
            for (const item of this.items(k)) {
                if (item === items[index]) continue;
                const r = this.rect(k,item);
                if (a.minX < r.maxX-eps && a.maxX > r.minX+eps &&
                    a.minZ < r.maxZ-eps && a.maxZ > r.minZ+eps) return '这里已被占用';
            }
        }
        return '';
    }

    place(kind: Kind, p: Pose, index = -1): string {
        const issue = this.check(kind,p,index);
        if (issue) return issue;
        const target = pose(p);
        if (index !== -1) Object.assign(this.items(kind)[index],target);
        else {
            if (kind === 'field') this.fields.push({...target, stage:'bare', left:0});
            else this[kind] = target;
            this.coins -= COST[kind];
        }
        this.layoutChanged();
        return '';
    }
    get hired() { return this.phase === 'home'; }
    get target() { return this.phase === 'cooking' || this.phase === 'visiting'; }
    get next() {
        if(this.phase==='home') return this.paused ? '休息中' : this.job ?
            { sow:'播种中', water:'浇水中', harvest:'收获中', sell:'出售中' }[this.job.tool] : '等待成熟';
        return {wild:'野生',cooking:'闻香而来',visiting:'等待邀请'}[this.phase];
    }

    use(tool: Tool, i: number, auto = false): string {
        const field = this.fields[i];
        if (!field || actions[field.stage] !== tool) return '这块地暂时不需要操作';
        let n = 0;
        if(tool==='sow') {
            // A free emergency seed prevents a soft lock if the last coin is spent.
            n = Math.min(this.coins, 1);
            this.coins -= n;
            field.stage = 'dry';
        } else if(tool==='water') {
            field.stage = 'growing';
            field.left = GROW;
        } else {
            field.stage = 'bare';
            this.carrots += n = 2;
        }
        if(auto) this.workCount++;
        this.emit({ kind:tool, at:i, n, auto });
        return '';
    }

    act(tool: Tool, index?: number) {
        const i = index ?? this.fields.findIndex(f=>actions[f.stage] === tool);
        if(i===-1) return { sow:'没有空地，先收获成熟的胡萝卜', water:'没有缺水的地，先播种吧', harvest:'暂无成熟作物，给幼苗浇水吧', sell:'' }[tool];
        return this.use(tool,i);
    }

    sell(n: number, auto = false) {
        if(!this.stall) return '先放置免费的售卖台';
        if(!cash(n) || n === 0 || n > this.carrots) return '先收获一些胡萝卜吧';
        this.carrots -= n;
        this.coins += n*PRICE;
        this.earned += n*PRICE;
        if(auto) this.workCount++;
        this.emit({kind:'sell',at:-1,n:n*PRICE,auto});
        return '';
    }

    lure() {
        if(this.phase!=='wild') return;
        if(!this.pot) return '先放置诱捕器';
        if(this.carrots < BAIT) return '还差 '+(BAIT-this.carrots)+' 根胡萝卜';
        this.carrots -= BAIT;
        this.phase = 'cooking';
        this.timer = 3;
        return '';
    }
    invite() {
        if(this.phase !== 'visiting') return;
        this.phase = 'home';
        this.timer = 0;
        this.emit({kind:'friend',at:-1,n:1,auto:false});
    }
    toggle() {
        if(!this.hired) return;
        this.paused = !this.paused;
        this.job = null;
    }

    private pickJob(): Job | null {
        if(this.stall && this.carrots >= 6) return {tool:'sell',at:-1,...this.approach('stall',this.stall),wait:.65};
        for (const stage of ['ripe','dry','bare'] as Stage[]) {
            let best = -1, dist = Infinity;
            this.fields.forEach((f,i)=>{
                const d = Math.hypot(this.pet.x-f.x,this.pet.z-f.z);
                if(f.stage===stage && d<dist) { dist=d; best=i; }
            });
            if(best>=0) {
                const f=this.fields[best];
                return { tool:actions[stage] as Tool, at:best, ...this.approach('field',f), wait:.62 };
            }
        }
        return null;
    }

    private onField(p: Place) {
        return this.fields.some(f => Math.abs(p.x-f.x) < 1.37 && Math.abs(p.z-f.z) < 1.37);
    }

    // Crops can be stepped over. Only actual buildings are impassable.
    private layoutChanged() {
        this.job = this.destination = null;
        this.walls = [];
        for (const kind of ['inn','stall','pot'] as const) {
            const building = this[kind];
            if (building) this.walls.push(this.rect(kind,building,.18));
        }
        let best = Infinity;
        this.idle = this.rest;
        for (let i=-6; i<=6; i++) for (let j=-6; j<=6; j++) {
            const p = { x:this.rest.x+.6*i, z:this.rest.z+.6*j };
            if (!contains(this.bounds,p) || this.walls.some(w=>contains(w,p))) continue;
            const score = i*i+j*j+(this.onField(p) ? 100 : 0);
            if (score < best) { this.idle=p; best=score; }
        }
        this.visitor = this.pot ? this.approach('pot',this.pot) : this.idle;
        if (this.walls.some(w=>contains(w,this.pet))) Object.assign(this.pet,this.idle);
    }

    // Prefer a free side of the target, even if that means walking slightly farther.
    private approach(kind: Kind, target: Pose): Place {
        const [w,d] = sizes[kind], a = target.yaw*Math.PI/180;
        let nearest = this.idle, best = Infinity;
        for (const t of [0,-.68,.68]) {
            for (const [x,z] of [[t,d/2+.42],[w/2+.42,t],[-w/2-.42,t],[t,-d/2-.42]]) {
                const p = { x:target.x+x*Math.cos(a)+z*Math.sin(a),
                            z:target.z+z*Math.cos(a)-x*Math.sin(a) };
                if (this.walls.some(wall=>contains(wall,p))) continue;
                const cost = (this.onField(p) ? 30 : 0) + (contains(this.bounds,p) ? 0 : 16) +
                    (kind === 'field' ? distance(this.pet,p) : (z > d/2 ? 0 : 2)+Math.abs(x+.68));
                if (cost < best) { nearest=p; best=cost; }
            }
        }
        return nearest;
    }

    private moveTo(to: Place, dt: number) {
        if(this.destination !== to) {
            this.destination = to;
            this.route = waypoints(this.pet,to,this.walls);
        }
        const p=this.pet;
        const next=this.route[0] || to;
        const dx=next.x-p.x, dz=next.z-p.z;
        const d=Math.hypot(dx,dz);
        if(d<eps) {
            p.moving = !!this.route.length;
            this.route.shift();
            return !p.moving;
        }
        p.moving=true;
        const step = Math.min(1,dt*3.75/d);
        p.x+=dx*step; p.z+=dz*step;
        p.yaw=Math.atan2(dx,dz)*180/Math.PI;
        return false;
    }

    update(dt: number) {
        for(const f of this.fields) {
            if(f.stage==='growing' && (f.left-=dt)<=0) {
                f.stage='ripe'; f.left=0;
            }
        }
        if(this.target && (this.timer-=dt)<=0) {
            if(this.phase==='cooking') {
                this.phase='visiting'; this.timer=60;
                this.emit({kind:'arrived',at:-1,n:0,auto:false});
            } else {
                this.phase='wild'; this.timer=0;
                this.emit({kind:'leave',at:-1,n:0,auto:false});
            }
        }
        if(!this.hired || this.paused) {
            if(this.moveTo(this.target ? this.visitor : this.idle,dt)) this.pet.yaw=-19;
            return;
        }
        const j=this.job || (this.job=this.pickJob());
        if(!j) {
            if(this.moveTo(this.idle,dt)) this.pet.yaw=-19;
            return;
        }
        if(j.tool==='sell' ? this.carrots<6 : actions[this.fields[j.at].stage]!==j.tool) {
            this.job=null; return;
        }
        if(!this.moveTo(j,dt)) return;
        const face = j.tool==='sell' ? this.stall! : this.fields[j.at];
        this.pet.yaw = Math.atan2(face.x-this.pet.x,face.z-this.pet.z)*180/Math.PI;
        if((j.wait-=dt)>0) return;
        this.job=null;
        if(j.tool==='sell') this.sell(this.carrots-2,true);
        else this.use(j.tool,j.at,true);
    }

    save() {
        const { coins, carrots, inn, stall, pot, fields, earned, workCount, phase, timer, paused }=this;
        return JSON.stringify({version:2,coins,carrots,inn,stall,pot,fields,earned,workCount,phase,timer,paused});
    }
    static load(json: string | null, layout: Partial<SceneLayout> = {}) {
        const s=new Homestead(layout);
        if(!json) return s;
        try {
            const v=JSON.parse(json);
            const legacy = v.version === undefined || v.version === 1;
            if(![v.coins,v.carrots,v.earned,v.workCount].every(cash) ||
                ['wild','cooking','visiting','home'].indexOf(v.phase)<0 ||
                !Number.isFinite(v.timer) || v.timer<0 || v.timer>60 ||
                !Array.isArray(v.fields) || v.fields.length>LIMIT.field ||
                (!v.fields.length && v.coins < COST.field && !v.carrots) ||
                (legacy ? v.fields.length!==6 : v.version!==2) ||
                !v.fields.every((f:Field)=>typeof f.stage==='string' && Object.prototype.hasOwnProperty.call(actions,f.stage) &&
                    Number.isFinite(f.left) && f.left>=0 && f.left<=GROW)) return s;

            // Old saves had six hard-coded beds and a built-in lure. Retain their crops.
            const map: Partial<SceneLayout> = legacy ? {
                inn:INN, stall:STALL, pot:POT,
                fields:v.fields.map((_: Field,i: number)=>({x:(i%3-1)*2.4,z:i<3?-1.2:1.2,yaw:0}))
            } : { inn:v.inn, stall:v.stall, pot:v.pot, fields:v.fields };
            if (!legacy && (v.stall===undefined || v.pot===undefined ||
                (v.pot===null && (v.phase==='visiting' || v.phase==='cooking')) ||
                ![v.inn,...v.fields,v.stall,v.pot].every((p: Pose|null) => p===null ||
                    (Number.isFinite(p.yaw) && p.yaw % 90 === 0)))) return s;
            const saved = new Homestead({ ...layout,...map });
            for (const kind of kinds) {
                if (saved.items(kind).some((p,i) => saved.check(kind,p,i))) return s;
            }
            saved.coins=v.coins; saved.carrots=v.carrots; saved.earned=v.earned; saved.workCount=v.workCount;
            saved.phase=v.phase; saved.timer=v.timer; saved.paused=!!v.paused;
            saved.fields.forEach((f,i)=>{ f.stage=v.fields[i].stage; f.left=v.fields[i].left; });
            return saved;
        } catch { /* Discard a partial or invalid save. */ }
        return s;
    }
}

// A line touching a wall edge is legal. Shrink the expanded box slightly to avoid
// blocking edge-to-edge paths due to floating point roundoff.
function clear(a: Place, b: Place, walls: Bounds[]) {
    return !walls.some(w => {
        let start = 0, end = 1;
        for (const axis of ['x','z'] as const) {
            const low = (axis==='x' ? w.minX : w.minZ)+eps;
            const high = (axis==='x' ? w.maxX : w.maxZ)-eps;
            const delta = b[axis]-a[axis];
            if (Math.abs(delta)<eps) {
                if (a[axis]<=low || a[axis]>=high) return false;
            } else {
                const t1 = (low-a[axis])/delta, t2 = (high-a[axis])/delta;
                start = Math.max(start,Math.min(t1,t2));
                end = Math.min(end,Math.max(t1,t2));
                if (start>=end) return false;
            }
        }
        return true;
    });
}

// Shortest path through the visible corners of at most three buildings.
// Only recomputed on a change of job or layout.
function waypoints(from: Place, to: Place, walls: Bounds[]): Place[] {
    if (clear(from,to,walls)) return [];
    const points = [from,to];
    for (const w of walls) {
        for (const x of [w.minX,w.maxX]) for (const z of [w.minZ,w.maxZ]) {
            if (!walls.some(b=>contains(b,{x,z}))) points.push({x,z});
        }
    }
    const cost = points.map(()=>Infinity), previous = points.map(()=>-1), visited = points.map(()=>false);
    cost[0]=0;
    while (true) {
        let i=-1;
        for (let j=0;j<points.length;j++) {
            if (!visited[j] && cost[j] < (i<0 ? Infinity : cost[i])) i=j;
        }
        if (i<0 || i===1) break;
        visited[i]=true;
        for (let j=1;j<points.length;j++) {
            if (visited[j]) continue;
            const d = cost[i]+distance(points[i],points[j]);
            if (d < cost[j] && clear(points[i],points[j],walls)) {
                cost[j]=d;
                previous[j]=i;
            }
        }
    }
    const path: Place[] = [];
    for (let j=previous[1];j>0;j=previous[j]) path.unshift(points[j]);
    return path;
}

