// Minecraft → Map Art Builder, its work (no page, so it can be tested): a block map (2D), a 3D model (Design's
// .mapart3d.json and other x, y, z lists) or a photo made into a Minecraft Bedrock add-on (.mcaddon): the art cut into
// 64 × 64 structure tiles (.mcstructure: little-endian NBT), functions that load them part by part (with ticking areas
// so far chunks are loaded, removed again by …/done) and a behaviour pack manifest. Brought in from the Bedrock Map
// Art Builder page, as a module; every add-on also carries the /manual instruction book (mapart-manual.js). All on
// this device.
/* eslint-disable */
import { addManual } from './mapart-manual.js';
import { createZip, crc32 } from '../../lib/zip.js';
import { W } from './nbt.js';
const ALIAS={terracotta:'hardened_clay',snow_block:'snow',dirt_path:'grass_path',magma_block:'magma',nether_quartz_ore:'quartz_ore',melon:'melon_block',slime_block:'slime',jack_o_lantern:'lit_pumpkin',spawner:'mob_spawner',note_block:'noteblock',red_nether_bricks:'red_nether_brick',nether_bricks:'nether_brick',end_stone_bricks:'end_bricks',cobweb:'web',grass:'grass_block',light_gray_concrete:'light_gray_concrete',silver_concrete:'light_gray_concrete',silver_wool:'light_gray_wool'};
const EMPTY=new Set(['','air','none','empty','null','void','-','.','transparent','minecraft:air','structure_void','minecraft:structure_void']);
const COLORS=['white','orange','magenta','light_blue','yellow','lime','pink','gray','light_gray','cyan','purple','blue','brown','green','red','black'];
const RGB={
concrete:[[207,213,214],[224,97,1],[169,48,159],[36,137,199],[241,175,21],[94,169,24],[214,101,143],[55,58,62],[125,125,115],[21,119,136],[100,32,156],[45,47,143],[96,60,32],[73,91,36],[142,33,33],[8,10,15]],
wool:[[234,236,237],[241,118,20],[190,69,180],[58,175,217],[249,198,40],[112,185,26],[238,141,172],[63,68,72],[142,142,135],[21,138,145],[122,42,173],[53,57,157],[114,72,41],[85,110,28],[161,39,35],[21,21,26]],
terracotta:[[210,178,161],[162,84,38],[150,88,109],[113,109,138],[186,133,35],[104,118,53],[162,78,79],[58,42,36],[135,107,98],[87,91,91],[118,70,86],[74,60,91],[77,51,36],[76,83,42],[143,61,47],[37,23,16]]};
const PALETTE=[];// {name, rgb, family}
for(const fam of ['concrete','wool','terracotta'])COLORS.forEach((c,i)=>PALETTE.push({name:'minecraft:'+c+'_'+fam,rgb:RGB[fam][i],family:fam}));
PALETTE.push({name:'minecraft:hardened_clay',rgb:[152,94,68],family:'terracotta'});
const COLOR_OF={};PALETTE.forEach(p=>COLOR_OF[p.name]=p.rgb);


// ---- block names + states ----
const STATE_ALIAS={axis:'pillar_axis'};
function typedState(v){if(typeof v==='boolean')return v;if(typeof v==='number')return v;const t=String(v).trim();if(t==='true')return true;if(t==='false')return false;if(/^-?\d+$/.test(t))return parseInt(t,10);return t;}
function parseStateStr(str){const o={};if(!str)return o;for(const part of str.split(',')){const m=part.split(/[=:]/);if(m.length<2)continue;const k=m[0].trim().replace(/^"|"$/g,''),v=m.slice(1).join('=').trim().replace(/^"|"$/g,'');if(k)o[STATE_ALIAS[k]||k]=typedState(v);}return o;}
// returns canonical key "ns:id" or "ns:id[k=v,...]" (states sorted), or null for empty
function normBlock(raw,statesObj){
  if(raw==null)return null;
  if(typeof raw==='object'&&!Array.isArray(raw)){return normBlock(pick(raw,NAMEKEYS),raw.states||raw.state||raw.properties);}
  let s=String(raw).trim().replace(/^["']|["']$/g,'').trim();
  let st={};const m=s.match(/^(.*?)\[(.*)\]$/);if(m){s=m[1].trim();st=parseStateStr(m[2]);}
  s=s.toLowerCase();
  if(EMPTY.has(s))return null;
  s=s.replace(/\s+/g,'_');
  let ns='minecraft',id=s;if(s.includes(':'))[ns,id]=s.split(':',2);
  if(ns==='minecraft'&&ALIAS[id])id=ALIAS[id];
  if(!id||EMPTY.has(id))return null;
  if(statesObj&&typeof statesObj==='object')for(const [k,v] of Object.entries(statesObj))st[STATE_ALIAS[k]||k]=typedState(v);
  const ks=Object.keys(st).sort();
  return ns+':'+id+(ks.length?'['+ks.map(k=>k+'='+st[k]).join(',')+']':'');
}
const normName=normBlock;
function splitKey(key){const m=key.match(/^(.*?)\[(.*)\]$/);return m?{name:m[1],states:parseStateStr(m[2])}:{name:key,states:{}};}
function baseName(key){const i=key.indexOf('[');return i<0?key:key.slice(0,i);}

const NAMEKEYS=['block','name','id','type','material','blockname','block_name','blockid','block_id','minecraft'];
const XKEYS=['x','col','column','px','i'],YKEYS=['y','row','py','z','j'];
function pick(o,keys){for(const k of Object.keys(o)){if(keys.includes(k.toLowerCase().replace(/\s/g,'')))return o[k];}return undefined;}
const num=v=>v!==''&&v!=null&&Number.isFinite(+v);
const has3=o=>o&&typeof o==='object'&&num(o.x)&&num(o.y)&&num(o.z);

// ---- 2D parsing (grid[row][col]) ----
function gridFromCells(cells){
  if(!cells.length)throw new Error('No blocks found in the input.');
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const [x,y] of cells){if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;}
  const w=maxX-minX+1,h=maxY-minY+1;
  if(w>2048||h>2048)throw new Error('Too large: '+w+'×'+h+'. Keep it within 2048×2048.');
  const g=Array.from({length:h},()=>Array(w).fill(null));
  for(const [x,y,n] of cells)g[y-minY][x-minX]=normBlock(n);
  return g;
}
// ---- 3D model ----
const MAX_BLOCKS=9000000;
function modelFromCells(cells){// cells: iterable of [x,y,z,rawName]
  const pal=[],pidx=new Map(),cache=new Map();let n=0;
  const xs=[],ys=[],zs=[],ps=[];
  for(const [x,y,z,r] of cells){
    if(!num(x)||!num(y)||!num(z))throw new Error('A 3D block is missing a numeric x, y or z.');
    let key;if(typeof r==='string'){key=cache.get(r);if(key===undefined){key=normBlock(r);cache.set(r,key);}}else key=normBlock(r);
    if(!key)continue;
    let p=pidx.get(key);if(p===undefined){p=pal.length;pal.push(key);pidx.set(key,p);}
    xs.push(Math.round(x));ys.push(Math.round(y));zs.push(Math.round(z));ps.push(p);
    if(++n>MAX_BLOCKS)throw new Error('More than '+MAX_BLOCKS.toLocaleString()+' blocks. Reduce the model.');
  }
  if(!n)throw new Error('No blocks found in the 3D input.');
  return finishModel(Int32Array.from(xs),Int32Array.from(ys),Int32Array.from(zs),Int32Array.from(ps),pal);
}
function finishModel(xs,ys,zs,ps,pal){
  let mx=Infinity,my=Infinity,mz=Infinity,Mx=-Infinity,My=-Infinity,Mz=-Infinity;
  for(let i=0;i<xs.length;i++){const x=xs[i],y=ys[i],z=zs[i];if(x<mx)mx=x;if(x>Mx)Mx=x;if(y<my)my=y;if(y>My)My=y;if(z<mz)mz=z;if(z>Mz)Mz=z;}
  for(let i=0;i<xs.length;i++){xs[i]-=mx;ys[i]-=my;zs[i]-=mz;}
  const m={w:Mx-mx+1,hgt:My-my+1,d:Mz-mz+1,xs,ys,zs,ps,palette:pal,count:xs.length};
  // dedupe: later entries win
  const seen=new Map();let dup=0;for(let i=0;i<m.count;i++){const k=(xs[i]*4096+ys[i])*4096+zs[i];if(seen.has(k)){dup++;}seen.set(k,i);}
  if(dup){const keep=[...seen.values()].sort((a,b)=>a-b);const f=a=>Int32Array.from(keep,i=>a[i]);m.xs=f(xs);m.ys=f(ys);m.zs=f(zs);m.ps=f(ps);m.count=keep.length;}
  return m;
}
function fromLayers(layers,pal){// layers[y][z][x], y bottom->top
  const cells=[];
  layers.forEach((L,y)=>{if(!Array.isArray(L))throw new Error('Each layer must be a 2D grid.');L.forEach((row,z)=>{const r=typeof row==='string'&&pal&&!Array.isArray(pal)?[...row]:row;r.forEach((c,x)=>{let v=c;if(pal){if(Array.isArray(pal)&&typeof c==='number')v=c<0?null:pal[c];else if(!Array.isArray(pal))v=pal[c];}if(v!=null)cells.push([x,y,z,v]);});});});
  return modelFromCells(cells);
}
function fromArray(a){
  if(!a.length)throw new Error('Input list is empty.');
  const f=a[0];
  if(Array.isArray(f)&&f.length===4&&num(f[0])&&num(f[1])&&num(f[2])&&!Array.isArray(f[3]))return {model:modelFromCells(a)};
  if(Array.isArray(f))return {grid:a.map(r=>r.map(c=>normBlock(c)))};
  if(typeof f==='object'){
    if(a.some(has3))return {model:modelFromCells(a.map(o=>[+o.x,+o.y,+o.z,o.states||o.state||o.properties?{name:pick(o,NAMEKEYS),states:o.states||o.state||o.properties}:pick(o,NAMEKEYS)]))};
    return {grid:gridFromCells(a.map(o=>{const x=+pick(o,XKEYS),y=+pick(o,YKEYS),n=o.states?{name:pick(o,NAMEKEYS),states:o.states}:pick(o,NAMEKEYS);if(!Number.isFinite(x)||!Number.isFinite(y))throw new Error('Each block needs x and y (or row/col).');return [x,y,n];}))};
  }
  throw new Error('Unrecognized list format.');
}
function fromJSON(j){
  if(Array.isArray(j))return fromArray(j);
  if(!j||typeof j!=='object')throw new Error('Could not find block data in that JSON.');
  const pal=j.palette||j.blocks_palette||j.legend;
  // canonical 3D: {format:"mapart-3d", palette:[...], blocks:[[x,y,z,i],...]}
  if(Array.isArray(j.blocks)&&Array.isArray(pal)&&Array.isArray(j.blocks[0])&&j.blocks[0].length===4&&typeof j.blocks[0][3]==='number'){
    return {model:modelFromCells(j.blocks.map(b=>{const p=pal[b[3]];if(p===undefined)throw new Error('Block ['+b.join(',')+'] points to palette index '+b[3]+', which does not exist.');return [b[0],b[1],b[2],p];}))};
  }
  if(Array.isArray(j.layers))return {model:fromLayers(j.layers,pal)};
  for(const k of ['blocks','voxels','grid','map','pixels','data','cells','layout','placements','rows']){
    if(Array.isArray(j[k])){
      const a=j[k];
      if(pal&&Array.isArray(a[0])&&typeof a[0][0]==='number'&&!(a[0].length===4&&typeof a[0][3]!=='number'))return {grid:a.map(r=>r.map(i=>normBlock(pal[i])))};
      if(typeof a[0]==='string'&&pal&&!Array.isArray(pal))return {grid:a.map(r=>[...r].map(ch=>normBlock(pal[ch])))};
      if(typeof a[0]==='string'&&j.width){const w=+j.width;const g=[];for(let i=0;i<a.length;i+=w)g.push(a.slice(i,i+w).map(x=>normBlock(x)));return {grid:g};}
      return fromArray(a);
    }
  }
  const ks=Object.keys(j);
  if(ks.length&&ks.every(k=>/^-?\d+\s*[,_ ]\s*-?\d+\s*[,_ ]\s*-?\d+$/.test(k)))return {model:modelFromCells(ks.map(k=>{const [x,y,z]=k.split(/[,_ ]+/).map(Number);return [x,y,z,j[k]];}))};
  if(ks.length&&ks.every(k=>/^-?\d+\s*[,_ ]\s*-?\d+$/.test(k)))return {grid:gridFromCells(ks.map(k=>{const [x,y]=k.split(/[,_ ]+/).map(Number);return [x,y,j[k]];}))};
  if(ks.length&&ks.every(k=>Array.isArray(j[k])&&(j[k].length===0||Array.isArray(j[k][0])||typeof j[k][0]==='object'))){
    const first=ks.map(k=>j[k][0]).find(Boolean);
    if(first&&(Array.isArray(first)?first.length===3:has3(first))){const cells=[];for(const k of ks)for(const p of j[k])cells.push(Array.isArray(p)?[p[0],p[1],p[2],k]:[+p.x,+p.y,+p.z,k]);return {model:modelFromCells(cells)};}
    const cells=[];for(const k of ks)for(const p of j[k]){cells.push(Array.isArray(p)?[p[0],p[1],k]:[+pick(p,XKEYS),+pick(p,YKEYS),k]);}return {grid:gridFromCells(cells)};
  }
  throw new Error('Could not find a block grid or 3D block list in that JSON.');
}
function splitCSVLine(l,d){const out=[];let cur='',q=false;for(let i=0;i<l.length;i++){const c=l[i];if(q){if(c=='"'){if(l[i+1]=='"'){cur+='"';i++;}else q=false;}else cur+=c;}else if(c=='"')q=true;else if(c===d){out.push(cur);cur='';}else cur+=c;}out.push(cur);return out.map(s=>s.trim());}
function fromCSV(t){
  const lines=t.split(/\r?\n/).filter(l=>l.trim());
  const d=lines[0].includes('\t')?'\t':lines[0].includes(',')?',':lines[0].includes(';')?';':/\s/;
  const rows=lines.map(l=>d instanceof RegExp?l.trim().split(/\s+/):splitCSVLine(l,d));
  const head=rows[0].map(h=>h.toLowerCase().replace(/\s/g,''));
  const ni=head.findIndex(h=>NAMEKEYS.includes(h)),xi=head.indexOf('x'),yi=head.indexOf('y'),zi=head.indexOf('z'),si=head.findIndex(h=>h==='states'||h==='state'||h==='properties');
  if(ni>=0&&xi>=0&&yi>=0&&zi>=0)return {model:modelFromCells(rows.slice(1).map(r=>[+r[xi],+r[yi],+r[zi],si>=0&&r[si]?r[ni]+'['+r[si].replace(/^\[|\]$/g,'')+']':r[ni]]))};
  const xj=head.findIndex(h=>XKEYS.includes(h)),yj=head.findIndex(h=>YKEYS.includes(h));
  if(xj>=0&&yj>=0&&ni>=0)return {grid:gridFromCells(rows.slice(1).map(r=>[+r[xj],+r[yj],r[ni]]))};
  return {grid:rows.map(r=>r.map(c=>normBlock(c)))};
}
// returns {kind:'2d',grid} | {kind:'3d',model}
function parseInput(text){
  const t=text.trim();if(!t)throw new Error('Nothing to convert yet.');
  let r;
  if(/^[\[{]/.test(t)){let j;try{j=JSON.parse(t);}catch(e){throw new Error('That looks like JSON but has a syntax error: '+e.message);}r=fromJSON(j);}
  else r=fromCSV(t);
  if(r.model){const m=r.model;if(m.w>2048||m.d>2048)throw new Error('3D model footprint '+m.w+'×'+m.d+' is over 2048 per side.');if(m.hgt>384)throw new Error('3D model is '+m.hgt+' blocks tall; the world is only 384 tall.');return {kind:'3d',model:m};}
  let g=r.grid;const w=Math.max(...g.map(x=>x.length));g=g.map(x=>x.concat(Array(w-x.length).fill(null)));
  if(!g.some(x=>x.some(Boolean)))throw new Error('Parsed the grid but every cell was empty.');
  return {kind:'2d',grid:g};
}
function nearest(r,g,b,pal){let best=null,bd=Infinity;for(const p of pal){const [R,G,B]=p.rgb,rm=(r+R)/2,dr=r-R,dg=g-G,db=b-B;const d=(2+rm/256)*dr*dr+4*dg*dg+(2+(255-rm)/256)*db*db;if(d<bd){bd=d;best=p.name;}}return best;}
function gridFromPixels(data,w,h,pal){const g=[];for(let y=0;y<h;y++){const row=[];for(let x=0;x<w;x++){const i=(y*w+x)*4;row.push(data[i+3]<128?null:nearest(data[i],data[i+1],data[i+2],pal));}g.push(row);}return g;}

// ---- little-endian NBT (the writer: nbt.js) ----
const enc=new TextEncoder();
function defaultStates(name){
  const id=name.split(':')[1]||'';const s={};
  if(/_leaves$/.test(id)||id==='azalea_leaves_flowered'){s.persistent_bit=true;s.update_bit=false;}
  if((/(_log|_wood|_stem|_hyphae)$/.test(id)&&id!=='mushroom_stem')||['hay_block','bone_block','quartz_pillar','purpur_pillar','basalt','polished_basalt','deepslate','muddy_mangrove_roots','ochre_froglight','verdant_froglight','pearlescent_froglight'].includes(id))s.pillar_axis='y';
  if(['hay_block','bone_block'].includes(id))s.deprecated=0;
  return s;
}
const BLOCK_VERSION=18168865;
function writeState(w,k,v){if(typeof v==='boolean'){w.tag(1,k);w.u8(v?1:0);}else if(typeof v==='number'){w.tag(3,k);w.i32(v|0);}else{w.tag(8,k);w.str(String(v));}}
// sx,sy,sz dims; L0 Int32Array indices (x*sy*sz+y*sz+z), keys: palette keys
function writeStructure(sx,sy,sz,L0,keys){
  const N=sx*sy*sz,w=new W(N*8+keys.length*96+1024);
  w.u8(10);w.str('');
  w.tag(3,'format_version');w.i32(1);
  w.tag(9,'size');w.u8(3);w.i32(3);w.i32(sx);w.i32(sy);w.i32(sz);
  w.tag(10,'structure');
    w.tag(9,'block_indices');w.u8(9);w.i32(2);
      w.u8(3);w.i32(N);w.i32s(L0);
      w.u8(3);w.i32(N);w.fill32(-1,N);
    w.tag(9,'entities');w.u8(10);w.i32(0);
    w.tag(10,'palette');
      w.tag(10,'default');
        w.tag(9,'block_palette');w.u8(10);w.i32(keys.length);
        for(const key of keys){
          const {name,states}=splitKey(key),st={...defaultStates(name),...states};
          w.tag(8,'name');w.str(name);
          w.tag(10,'states');for(const [k,v] of Object.entries(st))writeState(w,k,v);w.u8(0);
          w.tag(3,'version');w.i32(BLOCK_VERSION);
          w.u8(0);
        }
        w.tag(10,'block_position_data');w.u8(0);
      w.u8(0);
    w.u8(0);
  w.u8(0);
  w.tag(9,'structure_world_origin');w.u8(3);w.i32(3);w.i32(0);w.i32(0);w.i32(0);
  w.u8(0);
  return w.bytes();
}
// ---- zip: Command's own writer (lib/zip.js) ----
const makeZip=(files)=>createZip(files.map((f)=>({name:f.name,bytes:f.data})));// [{name, data:Uint8Array}]
function uuid(){const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
function slug(s){return (String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,32))||'art';}

const LIMITS={maxSide:2048,maxHeight:384,maxBlocks:MAX_BLOCKS,tile:64,section:128,sectionsPerPart:4,yMin:-64,yMax:319};
// ---- convert any input into a voxel model in art-local space (x east, y up, z south) ----
function voxelsFrom(src,o){
  const k=Math.max(1,o.scale|0||1);
  if(src.kind==='3d'){
    const m=src.model;if(k===1)return m;
    const n=m.count*k*k*k;if(n>MAX_BLOCKS)throw new Error('At '+k+'× this model is '+n.toLocaleString()+' blocks, over the '+MAX_BLOCKS.toLocaleString()+' limit. Lower the scale.');
    const xs=new Int32Array(n),ys=new Int32Array(n),zs=new Int32Array(n),ps=new Int32Array(n);let p=0;
    for(let i=0;i<m.count;i++)for(let a=0;a<k;a++)for(let b=0;b<k;b++)for(let c=0;c<k;c++){xs[p]=m.xs[i]*k+a;ys[p]=m.ys[i]*k+b;zs[p]=m.zs[i]*k+c;ps[p]=m.ps[i];p++;}
    return {w:m.w*k,hgt:m.hgt*k,d:m.d*k,xs,ys,zs,ps,palette:m.palette,count:n};
  }
  const g=src.grid,H=g.length,Wd=g[0].length,flat=o.orient!=='wall',sup=flat&&o.support;
  const pal=[],pidx=new Map();const P=key=>{let i=pidx.get(key);if(i===undefined){i=pal.length;pal.push(key);pidx.set(key,i);}return i;};
  let cnt=0;for(const r of g)for(const c of r)if(c)cnt++;
  const n=cnt*k*k*(sup?2:1);if(n>MAX_BLOCKS)throw new Error('This is '+n.toLocaleString()+' blocks, over the '+MAX_BLOCKS.toLocaleString()+' limit. Lower the scale.');
  const xs=new Int32Array(n),ys=new Int32Array(n),zs=new Int32Array(n),ps=new Int32Array(n);let p=0;
  const stone=sup?P('minecraft:stone'):-1;
  for(let r=0;r<H;r++)for(let c=0;c<Wd;c++){const key=g[r][c];if(!key)continue;const pi=P(key);
    for(let a=0;a<k;a++)for(let b=0;b<k;b++){
      if(flat){const x=c*k+a,z=r*k+b;xs[p]=x;ys[p]=sup?1:0;zs[p]=z;ps[p]=pi;p++;if(sup){xs[p]=x;ys[p]=0;zs[p]=z;ps[p]=stone;p++;}}
      else{xs[p]=c*k+a;ys[p]=(H-1-r)*k+(k-1-b);zs[p]=0;ps[p]=pi;p++;}
    }}
  return {w:Wd*k,hgt:flat?(sup?2:1):H*k,d:flat?H*k:1,xs,ys,zs,ps,palette:pal,count:n};
}
function planSize(src,k,orient,support){
  k=Math.max(1,k|0||1);const errs=[];let w,hgt,d,blocks;
  if(src.kind==='3d'){const m=src.model;w=m.w*k;hgt=m.hgt*k;d=m.d*k;blocks=m.count*k*k*k;}
  else{const g=src.grid,flat=orient!=='wall';let c=0;for(const r of g)for(const x of r)if(x)c++;
    w=g[0].length*k;if(flat){d=g.length*k;hgt=support?2:1;blocks=c*k*k*(support?2:1);}else{d=1;hgt=g.length*k;blocks=c*k*k;}}
  if(w>LIMITS.maxSide||d>LIMITS.maxSide)errs.push('Final footprint '+w+'×'+d+' is over the '+LIMITS.maxSide+'-block limit per side. Lower the scale.');
  if(hgt>LIMITS.maxHeight)errs.push('That is '+hgt+' blocks tall; the world is only '+LIMITS.maxHeight+' tall. '+(src.kind==='3d'?'Lower the scale.':'Use flat, or lower the scale.'));
  if(blocks>MAX_BLOCKS)errs.push(blocks.toLocaleString()+' blocks is over the '+MAX_BLOCKS.toLocaleString()+' limit. Lower the scale.');
  const secs=Math.ceil(w/LIMITS.section)*Math.ceil(d/LIMITS.section);
  return {w,hgt,d,blocks,errs,parts:Math.ceil(secs/LIMITS.sectionsPerPart)};
}
function fmtRel(v){return '~'+(v?v:'');}
function buildAddon(src,opts){
  if(Array.isArray(src))src={kind:'2d',grid:src};
  const k=Math.max(1,opts.scale|0||1),is3d=src.kind==='3d',flat=!is3d&&opts.orient!=='wall',sup=flat&&!!opts.support;
  const pl=planSize(src,k,opts.orient,sup);if(pl.errs.length)throw new Error(pl.errs[0]);
  const v=voxelsFrom(src,{...opts,support:sup});
  const name=slug(opts.name),T=LIMITS.tile,S=LIMITS.section,folder='MapArt_'+name+'/',A=opts.anchor;
  const yOff=sup?-1:0;// flat+support: art layer sits at the anchor/feet, stone one below
  if(A){const yl=A.y+yOff,yh=A.y+yOff+v.hgt-1;if(yl<LIMITS.yMin||yh>LIMITS.yMax)throw new Error('With anchor Y '+A.y+' the build would span Y '+yl+' to '+yh+', outside the world (-64 to 319).');}
  const base=A?{x:A.x,y:A.y+yOff,z:A.z}:{x:-Math.floor(v.w/2),y:yOff,z:(!is3d&&!flat)?-4:-Math.floor(v.d/2)};
  const P=(lx,ly,lz)=>A?`${base.x+lx} ${base.y+ly} ${base.z+lz}`:`${fmtRel(base.x+lx)} ${fmtRel(base.y+ly)} ${fmtRel(base.z+lz)}`;
  // bucket voxels by 64x64 footprint tile
  const ntx=Math.ceil(v.w/T),ntz=Math.ceil(v.d/T),nt=ntx*ntz;
  const tid=new Int32Array(v.count),cnt=new Int32Array(nt+1);
  for(let i=0;i<v.count;i++){const t=Math.floor(v.zs[i]/T)*ntx+Math.floor(v.xs[i]/T);tid[i]=t;cnt[t+1]++;}
  for(let t=0;t<nt;t++)cnt[t+1]+=cnt[t];
  const order=new Int32Array(v.count),fillp=cnt.slice(0,nt);
  for(let i=0;i<v.count;i++)order[fillp[tid[i]]++]=i;
  const files=[],sections=new Map();let tiles=0;
  for(let tz=0;tz<ntz;tz++)for(let tx=0;tx<ntx;tx++){
    const t=tz*ntx+tx,a=cnt[t],b=cnt[t+1];if(a===b)continue;
    let y0=Infinity,y1=-Infinity;for(let j=a;j<b;j++){const y=v.ys[order[j]];if(y<y0)y0=y;if(y>y1)y1=y;}
    const sx=Math.min(T,v.w-tx*T),sz=Math.min(T,v.d-tz*T),sy=y1-y0+1;
    const L0=new Int32Array(sx*sy*sz).fill(-1),loc=new Map(),keys=[];
    for(let j=a;j<b;j++){const i=order[j];let li=loc.get(v.ps[i]);if(li===undefined){li=keys.length;keys.push(v.palette[v.ps[i]]);loc.set(v.ps[i],li);}
      L0[(v.xs[i]-tx*T)*sy*sz+(v.ys[i]-y0)*sz+(v.zs[i]-tz*T)]=li;}
    const sn='mapart_'+name+'_'+tz+'_'+tx;
    files.push({name:folder+'structures/'+sn+'.mcstructure',data:writeStructure(sx,sy,sz,L0,keys)});tiles++;
    const lx=tx*T,lz=tz*T,sk=Math.floor(lx/S)+','+Math.floor(lz/S);
    if(!sections.has(sk))sections.set(sk,{sx:Math.floor(lx/S),sz:Math.floor(lz/S),loads:[]});
    sections.get(sk).loads.push(`structure load mystructure:${sn} ${P(lx,y0,lz)}`);
  }
  const secs=[...sections.values()].sort((p,q)=>p.sz-q.sz||p.sx-q.sx);
  const parts=[];for(let i=0;i<secs.length;i+=LIMITS.sectionsPerPart)parts.push(secs.slice(i,i+LIMITS.sectionsPerPart));
  const an=(pi,si)=>'ma_'+name.slice(0,20)+'_'+(pi+1)+'_'+(si+1);
  const areaNames=[];parts.forEach((pt,pi)=>pt.forEach((_,si)=>areaNames.push(an(pi,si))));
  const partFns=parts.map((pt,pi)=>{
    // clear every ticking area this build uses (Bedrock allows 10 per world), then add this part's own
    const lines=areaNames.map(x=>'tickingarea remove '+x);
    pt.forEach((sec,si)=>{const x0=sec.sx*S,x1=Math.min(v.w,(sec.sx+1)*S)-1,z0=sec.sz*S,z1=Math.min(v.d,(sec.sz+1)*S)-1;lines.push(`tickingarea add ${P(x0,0,z0)} ${P(x1,0,z1)} ${an(pi,si)}`);});
    pt.forEach(sec=>lines.push(...sec.loads));
    lines.push(`say Map art ${name}: part ${pi+1} of ${parts.length} placed. If anything is missing, wait 5 seconds and run this command again.`);
    return lines.join('\n')+'\n';
  });
  const fnPath=n=>folder+'functions/mapart/'+name+'/'+n+'.mcfunction',cmds=[];
  if(parts.length===1){files.push({name:folder+'functions/mapart/'+name+'.mcfunction',data:enc.encode(partFns[0])});cmds.push('/function mapart/'+name);}
  else{partFns.forEach((f,i)=>{files.push({name:fnPath('part'+(i+1)),data:enc.encode(f)});cmds.push('/function mapart/'+name+'/part'+(i+1));});
    files.push({name:folder+'functions/mapart/'+name+'.mcfunction',data:enc.encode(`say Map art ${name} builds in ${parts.length} parts. Run /function mapart/${name}/part1 through part${parts.length}.\n`)});}
  const done=areaNames.map(x=>'tickingarea remove '+x).join('\n')+`\nsay Map art ${name}: temporary ticking areas removed.\n`;
  files.push({name:fnPath('done'),data:enc.encode(done)});cmds.push('/function mapart/'+name+'/done');
  const dims=is3d?`${v.w}×${v.hgt}×${v.d}`:`${v.w}×${flat?v.d:v.hgt}`;
  const manifest={format_version:2,header:{name:'Map Art: '+(opts.name||name),description:`${is3d?'3D build':'Pixel art'} ${dims}. Run ${cmds[0]}. Type /manual for the instruction book.`,uuid:uuid(),version:[1,0,0],min_engine_version:[1,21,0]},modules:[{type:'data',uuid:uuid(),version:[1,0,0]}]};
  addManual(files,folder,manifest,uuid);// (the /manual instruction book, the same in every add-on)
  files.push({name:folder+'manifest.json',data:enc.encode(JSON.stringify(manifest,null,2))});
  if(opts.icon)files.push({name:folder+'pack_icon.png',data:opts.icon});
  return {zip:makeZip(files),name,cmds,parts:parts.length,tiles,areas:areaNames.length,w:v.w,h:flat?v.d:v.hgt,hgt:v.hgt,d:v.d,count:v.count,partFns,done};
}



export { ALIAS, EMPTY, PALETTE, COLOR_OF, normBlock, splitKey, baseName, parseInput, fromJSON, gridFromPixels, nearest, writeStructure, makeZip, crc32, slug, LIMITS, MAX_BLOCKS, voxelsFrom, planSize, buildAddon, modelFromCells };
