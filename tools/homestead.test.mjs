// Run in the project root using Node 22.18+ or 24+.
// node --test tools/homestead.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Homestead, DEFAULT_LAYOUT, INN, STALL, POT, COST, GROW, snap } from '../assets/scripts/Homestead.ts';

const at = (x,z,yaw=0) => ({x,z,yaw});
function run(s,seconds,check=()=>{}) {
    for (let i=0; i<Math.round(seconds*30); i++) {
        s.update(1/30);
        check(s);
    }
}
function outsideWalls(s) {
    for (const name of ['inn','stall','pot']) {
        const p=s[name];
        if (!p) continue;
        const {w,d}=s.footprint(name,p.yaw);
        assert.ok(Math.abs(p.x-s.pet.x) >= w/2 || Math.abs(p.z-s.pet.z) >= d/2,
            'walked through ' + name + ' at ' + JSON.stringify(s.pet));
    }
}

test('new farm is playable but requires building a lure', () => {
    const s=new Homestead();
    assert.deepEqual(s.inn,INN);
    assert.deepEqual(s.stall,STALL);
    assert.deepEqual(s.fields.map(f=>f.stage),['ripe','dry','ripe']);
    assert.equal(s.pot,null);
    assert.equal(s.act('harvest'),'');
    assert.equal(s.act('harvest'),'');
    assert.match(s.lure(),/诱捕器/);
    assert.equal(s.carrots,4);
    assert.equal(s.place('pot',POT),'');
    assert.equal(s.coins,22);
    assert.equal(s.lure(),'');
    assert.equal(s.carrots,0);
    run(s,3.2);
    assert.equal(s.phase,'visiting');
    s.invite();
    assert.equal(s.hired,true);
    run(s,60,outsideWalls);
    assert.ok(s.workCount>10 && s.earned>0);
});

test('construction checks and failed commits are atomic', () => {
    const s=new Homestead();
    const before=s.save();
    for (const [k,p,i] of [
        ['field',INN], ['field',at(2.4,-1.2)], ['field',at(0,3.61)],
        ['field',at(4.81,-1.2)], ['field',at(0,1.2,45)], ['field',at(0,NaN)],
        ['field',at(0,1.2),3], ['field',at(0,1.2),-2], ['field',at(0,1.2),.1],
        ['inn',INN], ['stall',STALL], ['pot',POT,0], ['stall',at(-5.4,3.6,90),0],
    ]) {
        assert.ok(s.check(k,p,i));
        assert.equal(s.place(k,p,i),s.check(k,p,i));
    }
    assert.equal(s.check('pot',POT),'');
    assert.equal(s.save(),before);
    assert.equal(s.place('field',at(2.4,1.2)),'');
    assert.equal(s.fields[3].stage,'bare');
    assert.equal(s.coins,24);
    assert.equal(s.place('pot',POT),'');
    assert.ok(s.place('pot',at(0,1.2)));
    assert.equal(s.coins,16);
});

test('rotating a building swaps dimensions, moving a crop keeps its timer and cost', () => {
    const s=new Homestead();
    assert.deepEqual(s.footprint('stall',90),{w:1.2,d:3.6});
    assert.deepEqual(s.footprint('stall',180),{w:3.6,d:1.2});
    assert.equal(s.place('stall',at(4.8,.6,-90),0),'');
    assert.deepEqual(s.stall,at(4.8,.6,270));
    assert.ok(s.place('pot',POT));
    assert.equal(s.place('inn',at(-5.4,1.8,180),0),'');
    assert.equal(s.act('water',1),'');
    s.update(2);
    assert.equal(s.place('field',at(-2.4,1.2,90),1),'');
    assert.deepEqual(s.fields[1],{...at(-2.4,1.2,90),left:GROW-2,stage:'growing'});
    assert.equal(s.coins,30);
    s.update(GROW-2);
    assert.equal(s.fields[1].stage,'ripe');
});

test('default bounds can hold the market, inn, pot and all twelve fields', () => {
    const s=new Homestead();
    s.coins=100;
    assert.equal(s.place('stall',at(-5.4,4.2),0),'');
    assert.equal(s.place('pot',POT),'');
    for (const x of [-2.4,0,2.4,4.8]) for(const z of [1.2,3.6]) {
        assert.equal(s.place('field',at(x,z)),'');
    }
    assert.equal(s.place('field',at(-5.4,2.4)),'');
    assert.equal(s.fields.length,12);
    assert.equal(s.coins,100-COST.pot-COST.field*9);
    assert.match(s.place('field',at(0,0)),/上限/);
    assert.equal(s.place('field',at(-5.4,2.4,90),11),'');
    assert.equal(Homestead.load(s.save()).save(),s.save());
    s.phase='home';
    run(s,90,outsideWalls);
    assert.ok(s.earned>0);
});

test('free stall and seed recover after spending the last coins', () => {
    const s=new Homestead({stall:null});
    s.coins=0;
    s.act('harvest');
    assert.ok(s.sell(1));
    assert.match(s.place('field',at(0,1.2)),/金币/);
    assert.match(s.place('pot',POT),/金币/);
    assert.equal(s.act('sow'),'');
    assert.equal(s.coins,0);
    assert.equal(s.place('stall',STALL),'');
    assert.equal(s.sell(2),'');
    assert.equal(s.place('field',at(0,1.2)),'');
    assert.equal(s.coins,0);
    assert.equal(s.place('field',at(2.4,1.2,270),3),'');
});

test('custom scene markers, grid snapping and unsnapped legal positions', () => {
    const layout={bounds:{...DEFAULT_LAYOUT.bounds,maxX:11}, rest:{x:8,z:2},
        fields:[at(-1,-1,90),at(1.4,-1),at(3.8,-1)], inn:at(-5.3,-.5)};
    const s=Homestead.load(null,layout);
    assert.equal(s.pet.x,8);
    assert.equal(s.pet.z,2);
    assert.equal(s.place('pot',at(8.1,-1,180)),'');
    assert.equal(s.place('field',at(-1.1,1.45,90),0),'');
    assert.equal(layout.fields[0].x,-1);
    assert.equal(Homestead.load(s.save(),layout).save(),s.save());
    assert.deepEqual([-.1,.31,-.39,1.24,2.7,5.42].map(snap),[0,.6,-.6,1.2,3,5.4]);
});

test('moving the lure during a visit preserves the deadline and reroutes the visitor', () => {
    const s=new Homestead({pot:POT});
    s.carrots=4;
    s.lure();
    run(s,4);
    const remaining=s.timer;
    assert.equal(s.place('pot',at(-2.4,1.2,90),0),'');
    assert.equal(s.timer,remaining);
    run(s,5,outsideWalls);
    assert.ok(Math.hypot(s.pet.x-s.pot.x,s.pet.z-s.pot.z)<2);
    run(s,60);
    assert.equal(s.phase,'wild');
    assert.equal(s.timer,0);
    assert.equal(s.hired,false);
});

test('a new route avoids the inn, tracks moved sell targets and respects pause', () => {
    const s=new Homestead({inn:at(0,1.8),stall:at(-5.4,1.8),fields:[at(-4.8,-1.2)]});
    s.phase='home';
    s.carrots=6;
    s.update(.1);
    assert.equal(s.job.tool,'sell');
    assert.equal(s.place('stall',at(-5.4,3.6,180),0),'');
    assert.equal(s.job,null);
    s.update(.1);
    assert.ok(Math.abs(s.job.z-3.6)<1.3);
    run(s,6,outsideWalls);
    assert.ok(s.earned>0);
    s.toggle();
    const count=s.workCount;
    run(s,12,outsideWalls);
    assert.equal(s.workCount,count);
    s.toggle();
    run(s,10,outsideWalls);
    assert.ok(s.workCount>count);
});

test('moving a ripe field cancels its obsolete target and finds a clear work position', () => {
    const s=new Homestead({fields:[at(-2.4,-1.2)]});
    s.phase='home';
    s.update(.1);
    assert.equal(s.job.tool,'harvest');
    assert.equal(s.place('field',at(2.4,1.2),0),'');
    assert.equal(s.job,null);
    s.update(.1);
    assert.ok(Math.hypot(s.job.x-2.4,s.job.z-1.2)<2);
    assert.ok(Math.abs(s.job.x-2.4)>1.2 || Math.abs(s.job.z-1.2)>1.2);
    run(s,3,outsideWalls);
    assert.ok(s.carrots>0);
});

test('legacy six-field save retains crops, earnings, companion, and original lure', () => {
    const old={coins:17, carrots:6, earned:51, workCount:22, phase:'home', timer:0, paused:true,
        fields:['ripe','bare','dry','growing','ripe','bare'].map((stage,i)=>({
            x:(i%3-1)*2.4,z:i<3?-.92:1.52,stage,left:i===3?3.5:0
        }))};
    const s=Homestead.load(JSON.stringify(old));
    assert.deepEqual(s.pot,POT);
    assert.deepEqual(s.fields.map(f=>f.stage),old.fields.map(f=>f.stage));
    assert.equal(s.fields[3].left,3.5);
    for (const key of ['coins','carrots','earned','workCount','phase','timer','paused']) assert.equal(s[key],old[key]);
    assert.equal(Homestead.load(s.save()).save(),s.save());
});

test('invalid saves are discarded as a whole', () => {
    const fresh=new Homestead().save();
    assert.equal(Homestead.load('{').save(),fresh);
    for (const corrupt of [
        v=>v.coins=-1, v=>v.timer=62, v=>v.fields[0].left=-.2, v=>v.fields[2].stage='bad',
        v=>v.inn=null, v=>v.pot=at(0,0), v=>v.stall.yaw=39, v=>v.inn.x=-900,
        v=>v.fields[0]=v.fields[1], v=>v.phase='visiting', v=>v.version=48,
    ]) {
        const v=JSON.parse(fresh);
        v.earned=75;
        corrupt(v);
        assert.equal(Homestead.load(JSON.stringify(v)).save(),fresh);
    }
});

test('varied layouts keep working and round-trip after many edits', () => {
    // Fixed seed makes a failed layout reproducible across machines.
    let seed=123;
    const random=n => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n;
    for (let sample=0; sample<60; sample++) {
        const s=new Homestead({pot:POT});
        s.phase='home';
        s.coins=2000;
        for (let i=0; i<300; i++) {
            const kind=['inn','stall','pot','field','field','field'][random(6)];
            const index=kind==='field' ? random(s.fields.length+1)-1 : 0;
            const p=at((random(23)-12)*.6,(random(13)-4)*.6,random(4)*90);
            s.place(kind,p,index);
        }
        run(s,60,outsideWalls);
        assert.ok(s.earned>0,'no sales on layout '+sample);
        assert.equal(Homestead.load(s.save()).save(),s.save());
    }
});
