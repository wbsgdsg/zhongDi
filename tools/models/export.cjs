/**
 * Generate self-contained glTF 2.0 binaries for import by Creator 3.8.8.
 * Run from the project root. No runtime converter or npm dependency is needed.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const art = path.join(root, 'assets/art');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const json = p => Buffer.from(JSON.stringify(p, null, 2) + '\n');
const write = (p, content) => {
    if (!fs.existsSync(p) || !fs.readFileSync(p).equals(content)) fs.writeFileSync(p, content);
};
const padded = (buffer, fill = 0) =>
    Buffer.concat([buffer, Buffer.alloc((4 - buffer.byteLength % 4) % 4, fill)]);
function uint(value) {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(value);
    return out;
}

// Directional light and bounce are baked in model space for the unlit material.
// Custom meshes have their own per-instance illumination and tint baked in.
function bake(model, source) {
    const { p, n, c } = model;
    const count = p.length / 3;
    const color = new Float32Array(count * 4);
    const brightness = source === 'buddy' ? 1.035 : 1;
    const channels = c ? c.length / count : 0;
    if (![0, 3, 4].includes(channels)) throw Error('Unexpected vertex color count');
    for (let i = 0; i < count; i++) {
        const j = i * 3;
        const k = i * 4;
        const t = 255 * brightness / 65025;
        if (source === 'custom') {
            for (let a = 0; a < 4; a++) {
                color[k + a] = a < channels ? c[i * channels + a] / 255 : 1;
            }
            continue;
        }
        const dot = -.49 * n[j] + .79 * n[j + 1] + .36 * n[j + 2];
        const sun = Math.max(0, dot * .85 + .15);
        const ambient = .80 + .08 * n[j + 1];
        color[k] = Math.min(1, c[j] * t * (ambient + sun * .40) + .019);
        color[k + 1] = Math.min(1, c[j + 1] * t * (ambient + sun * .355) + .018);
        color[k + 2] = Math.min(1, c[j + 2] * t * (ambient + sun * .24) + .05 * (1 - sun));
        color[k + 3] = 1;
    }
    return color;
}

function encode(library, source) {
    const bin = [];
    const gltf = {
        asset: { version: '2.0', generator: 'Sprout Farm' },
        scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [],
        buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [],
    };
    function add(values, width, bounds = false) {
        const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
        const array = padded(bytes);
        const index = gltf.bufferViews.length;
        gltf.bufferViews.push({
            buffer: 0, byteOffset: gltf.buffers[0].byteLength, byteLength: bytes.length,
            target: width === 1 ? 34963 : 34962,
        });
        bin.push(array);
        gltf.buffers[0].byteLength += array.length;
        const data = {
            bufferView: index, componentType: width === 1 ? 5123 : 5126,
            count: values.length / width, type: width === 1 ? 'SCALAR' : 'VEC' + width,
        };
        if (bounds) {
            data.min = Array(width).fill(Infinity);
            data.max = Array(width).fill(-Infinity);
            values.forEach((x, i) => {
                const axis = i % width;
                data.min[axis] = Math.min(data.min[axis], x);
                data.max[axis] = Math.max(data.max[axis], x);
            });
        }
        if (!values.every(Number.isFinite)) throw Error('Non-finite geometry');
        gltf.accessors.push(data);
        return index;
    }
    for (const [name, m] of Object.entries(library)) {
        const size = m.p.length / 3;
        if (!Number.isInteger(size) || size < 1 || size > 65535 || m.i.length % 3 ||
            m.i.some(x => x < 0 || x >= size || !Number.isInteger(x))) {
            throw Error('Invalid geometry for ' + name);
        }
        const attributes = { POSITION: add(Float32Array.from(m.p), 3, true) };
        if (m.n?.length === m.p.length) {
            const normals = Float32Array.from(m.n);
            for (let k = 0; k < normals.length; k += 3) {
                const length = Math.hypot(...normals.subarray(k, k + 3));
                if (!length) normals[k + 1] = 1;
                else for (let j = 0; j < 3; j++) normals[k + j] /= length;
            }
            attributes.NORMAL = add(normals, 3);
        }
        attributes.COLOR_0 = add(bake(m, source), 4);
        if (m.uv?.length === size * 2) attributes.TEXCOORD_0 = add(Float32Array.from(m.uv), 2);
        const indices = add(Uint16Array.from(m.i), 1);
        const mesh = gltf.meshes.length;
        gltf.scenes[0].nodes.push(mesh);
        gltf.nodes.push({ name, mesh });
        gltf.meshes.push({ name, primitives: [{ attributes, indices }] });
    }
    const doc = padded(Buffer.from(JSON.stringify(gltf)), 32);
    const body = Buffer.concat(bin);
    return Buffer.concat([
        Buffer.from('glTF'), uint(2), uint(28 + doc.length + body.length),
        uint(doc.length), Buffer.from('JSON'), doc,
        uint(body.length), Buffer.from('BIN\0'), body,
    ]);
}

function makeMaterial(name, alpha) {
    const file = path.join(art, name + '.mtl');
    if (!fs.existsSync(file)) write(file, json({
        __type__: 'cc.Material', _name: name, _objFlags: 0, _native: '',
        _effectAsset: { __uuid__: 'a3cd009f-0ab0-420d-9278-b9fdab939bbc', __expectedType__: 'cc.EffectAsset' },
        _techIdx: alpha ? 1 : 0,
        _defines: [{ USE_VERTEX_COLOR: true, USE_INSTANCING: true, USE_TEXTURE: false }],
        _states: [{ rasterizerState: { cullMode: 0 }, depthStencilState: {}, blendState: { targets: [{}] } }],
        _props: [{}],
    }));
    const meta = file + '.meta';
    if (!fs.existsSync(meta)) write(meta, json({
        ver: '1.0.21', importer: 'material', imported: true, uuid: randomUUID(),
        files: ['.json'], subMetas: {}, userData: {},
    }));
    return read(meta).uuid;
}

fs.mkdirSync(art, { recursive: true });
const mapping = {
    material: makeMaterial('Orchard', false),
    alpha: makeMaterial('OrchardAlpha', true),
    meshes: {},
};
const libraries = ['village', 'buddy', 'custom'];
const expected = new Map();
for (const source of libraries) {
    const library = read(path.join(__dirname, 'source', source + '.json'));
    expected.set(source, Object.keys(library));
    const asset = path.join(art, source + '.glb');
    write(asset, encode(library, source));
    console.log(asset, Object.keys(library).length);
}
for (const source of libraries) {
    const meta = path.join(art, source + '.glb.meta');
    if (!fs.existsSync(meta)) {
        console.warn('Open the project in Creator, then repeat this command to refresh the mesh index.');
        process.exit(0);
    }
    const meshes = Object.values(read(meta).subMetas).filter(item => item.importer === 'gltf-mesh');
    if (meshes.length !== expected.get(source).length || meshes.some(item =>
        item.name !== expected.get(source)[item.userData.gltfIndex] + '.mesh')) {
        throw Error('Wait for Creator to reimport ' + source + '.glb before indexing changed meshes.');
    }
    for (const item of meshes) {
        const name = item.name.replace(/\.mesh$/, '');
        if (mapping.meshes[name]) throw Error('Mesh name conflict: ' + name);
        mapping.meshes[name] = item.uuid;
    }
}
fs.mkdirSync(path.join(root, 'temp'), { recursive: true });
write(path.join(root, 'temp/mesh-map.json'), json(mapping));
console.log('Indexed', Object.keys(mapping.meshes).length, 'mesh IDs in temp/mesh-map.json');
