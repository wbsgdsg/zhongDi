// Invoked by python tools/buddy/make_buddy.py --portrait with Node 22+.
// Orthographic rasterization directly from the same meshes as the in-game companion.
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const folder = path.resolve(__dirname, "../../assets/resources");
const model = require("../models/source/buddy.json");
fs.mkdirSync(folder, {recursive:true});
const firstCollarIndex = Number(process.argv[2]);
if (!Number.isInteger(firstCollarIndex)) throw Error("Run make_buddy.py --portrait");

const size = 192;
const aa = 5;
const w = size * aa;
const depth = new Float32Array(w*w).fill(-Infinity);
const pixels = new Uint8ClampedArray(w*w*3);
const yaw = 10*Math.PI/180;
const pitch = 13*Math.PI/180;

function rotate(x, y, z, rx) {
    const dx = x*Math.cos(yaw) + z*Math.sin(yaw);
    const dz = z*Math.cos(yaw) - x*Math.sin(yaw);
    return [dx, y*Math.cos(rx)-dz*Math.sin(rx), y*Math.sin(rx)+dz*Math.cos(rx)];
}

for (const name of ["head", "eyes", "sprout", "torso"]) {
    const mesh = model[name];
    const positions = [];
    const colors = [];
    for (let j=0; j<mesh.p.length; j+=3) {
        const [x,y,z] = rotate(mesh.p[j], mesh.p[j+1]-1.005, mesh.p[j+2], pitch);
        positions.push([(x*.665+.5)*w, (.5-y*.665)*w, z]);
        const [nx,ny,nz] = rotate(...mesh.n.slice(j,j+3), 0);
        const sun = Math.min(1, Math.max(0, (-.55*nx+.85*ny+.36*nz)*.65+.26));
        const albedo = mesh.c.slice(j,j+3);
        const rim = Math.max(0, -.3*nz+.65*nx+.75*ny)**4;
        colors.push(albedo.map((c,k) => c*(.75+.34*sun+.045*ny+.008*k)+rim*42));
    }

    const start = name === "torso" ? firstCollarIndex : 0;
    for (let j=start; j<mesh.i.length; j+=3) {
        const [a,b,c] = mesh.i.slice(j,j+3);
        const [ax,ay,az] = positions[a], [bx,by,bz] = positions[b], [cx,cy,cz] = positions[c];
        const area = (bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
        if (area >= 0) continue;
        const left = Math.max(0, Math.ceil(Math.min(ax,bx,cx)));
        const top = Math.max(0, Math.ceil(Math.min(ay,by,cy)));
        const right = Math.min(w-1, Math.floor(Math.max(ax,bx,cx)));
        const bottom = Math.min(w-1, Math.floor(Math.max(ay,by,cy)));
        for (let y=top; y<=bottom; y++) {
            for (let x=left; x<=right; x++) {
                const u = ((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/area;
                const v = ((bx-ax)*(y-ay)-(by-ay)*(x-ax))/area;
                const t = 1-u-v;
                if (u < -1e-8 || v < -1e-8 || t < -1e-8) continue;
                const z = az*t+bz*u+cz*v;
                const at = x+w*y;
                if (z < depth[at]) continue;
                depth[at] = z;
                for (let k=0; k<3; k++) {
                    pixels[at*3+k] = colors[a][k]*t+colors[b][k]*u+colors[c][k]*v;
                }
            }
        }
    }
}

// Downsample using coverage so transparent edges retain their true colour.
const row = size*4+1;
const rgba = Buffer.alloc(row*size);
for (let y=0; y<size; y++) {
    for (let x=0; x<size; x++) {
        const sum = [0,0,0];
        let count = 0;
        for (let i=0; i<aa; i++) {
            for (let j=0; j<aa; j++) {
                const p = (y*aa+j)*w+x*aa+i;
                if (depth[p] === -Infinity) continue;
                for (let k=0; k<3; k++) sum[k] += pixels[p*3+k];
                count++;
            }
        }
        const out = y*row+x*4+1;
        if (count) {
            for (let k=0; k<3; k++) rgba[out+k] = Math.round(sum[k]/count);
            rgba[out+3] = Math.round(255*count/(aa*aa));
        }
    }
}

function chunk(id, bytes) {
    const out = Buffer.alloc(bytes.length+12);
    out.writeUInt32BE(bytes.length);
    out.write(id,4);
    bytes.copy(out,8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4,out.length-4)),out.length-4);
    return out;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(size);
header.writeUInt32BE(size,4);
header.set([8,6],8);
const png = Buffer.concat([
    Buffer.from("89504e470d0a1a0a","hex"),
    chunk("IHDR",header), chunk("IDAT",zlib.deflateSync(rgba)), chunk("IEND",Buffer.alloc(0))
]);
const src = "data:image/png;base64," + png.toString("base64");
fs.writeFileSync(path.join(folder, "portrait.json"), JSON.stringify({src}));
