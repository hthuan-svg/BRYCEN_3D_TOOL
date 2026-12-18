/* Same bundled PCD parser and point order; no sampling or coordinate conversion. */
(function(root){
 'use strict';
 function clean(p,E){
  const a=p.geometry.getAttribute('position');if(!a)throw Error('PCD thiếu XYZ');
  const xyz=a.array,step=a.itemSize,finite=Number.isFinite;let count=0;
  for(let i=0;i<xyz.length;i+=step)if(finite(xyz[i])&&finite(xyz[i+1])&&finite(xyz[i+2]))count++;
  if(!count)throw Error('PCD không có điểm hợp lệ');
  if(count!==a.count){
   const keep=new Uint32Array(count);let k=0;for(let i=0;i<a.count;i++){const j=i*step;if(finite(xyz[j])&&finite(xyz[j+1])&&finite(xyz[j+2]))keep[k++]=i;}
   for(const [name,attr] of Object.entries(p.geometry.attributes)){
    if(attr.count!==a.count)continue;const values=new attr.array.constructor(count*attr.itemSize);
    for(let i=0;i<count;i++)for(let j=0;j<attr.itemSize;j++)values[i*attr.itemSize+j]=attr.array[keep[i]*attr.itemSize+j];
    p.geometry.setAttribute(name,new E.BufferAttribute(values,attr.itemSize,attr.normalized));
   }
  }
  const color=p.geometry.getAttribute('color');let rgb=null;
  if(color){if(color.itemSize===3&&!color.normalized&&color.array instanceof Float32Array)rgb=color.array.slice();else{rgb=new Float32Array(color.count*3);for(let i=0;i<color.count;i++){rgb[i*3]=color.getX(i);rgb[i*3+1]=color.getY(i);rgb[i*3+2]=color.getZ(i);}}}
  p.userData.originalColors=rgb;p.geometry.computeBoundingBox();if(count!==a.count||!p.geometry.boundingSphere)p.geometry.computeBoundingSphere();return p;
 }
 function pack(p,E){
  try{
   clean(p,E);const attributes={};let byteLength=p.userData.originalColors?.byteLength||0;
   for(const [name,a] of Object.entries(p.geometry.attributes)){attributes[name]={array:a.array,itemSize:a.itemSize,normalized:a.normalized};byteLength+=a.array.byteLength;}
   const b=p.geometry.boundingBox,s=p.geometry.boundingSphere;
   return {attributes,originalColors:p.userData.originalColors,box:{min:b.min.toArray(),max:b.max.toArray()},sphere:{center:s.center.toArray(),radius:s.radius},byteLength};
  }finally{p.geometry.dispose();p.material.dispose();}
 }
 function decodeBin(bytes,E){
  if(!bytes.byteLength||bytes.byteLength%16)throw Error('BIN Denso cần dữ liệu XYZI float32 little-endian (mỗi point 16 bytes)');
  const count=bytes.byteLength/16,view=new DataView(bytes),position=new Float32Array(count*3),intensity=new Float32Array(count),color=new Float32Array(count*3);
  for(let i=0;i<count;i++){
   const offset=i*16,x=view.getFloat32(offset,true),y=view.getFloat32(offset+4,true),z=view.getFloat32(offset+8,true);
   position.set([x,y,z],i*3);intensity[i]=view.getFloat32(offset+12,true);
   // Match the supplied converter's azimuth-based green/gray RGB coding.
   const azimuth=Math.atan2(y,x)*180/Math.PI,channel=azimuth>=-65&&azimuth<=65?1:128/255;
   color.set(channel===1?[0,1,0]:[channel,channel,channel],i*3);
  }
  const geometry=new E.BufferGeometry();geometry.setAttribute('position',new E.BufferAttribute(position,3));geometry.setAttribute('intensity',new E.BufferAttribute(intensity,1));geometry.setAttribute('color',new E.BufferAttribute(color,3));
  return pack(new E.Points(geometry,new E.PointsMaterial()),E);
 }
 function decode(bytes,E,F,format='pcd'){
  if(format==='bin')return decodeBin(bytes,E);
  if(format!=='pcd')throw Error('Định dạng point cloud không được hỗ trợ: '+format);
  F.validatePCD(bytes);return pack(new E.PCDLoader().parse(bytes),E);
 }
 function unpack(data,E,size){
  const g=new E.BufferGeometry();g.computeBoundingBox();g.computeBoundingSphere();
  g.boundingBox.min.fromArray(data.box.min);g.boundingBox.max.fromArray(data.box.max);g.boundingSphere.center.fromArray(data.sphere.center);g.boundingSphere.radius=data.sphere.radius;
  for(const [name,a] of Object.entries(data.attributes))g.setAttribute(name,new E.BufferAttribute(a.array,a.itemSize,a.normalized));
  const p=new E.Points(g,new E.PointsMaterial({size,sizeAttenuation:false,color:'#586bff'}));p.userData.originalColors=data.originalColors;return p;
 }
 root.PointCodec={clean,decode,decodeBin,unpack};
})(typeof self!=='undefined'?self:window);
