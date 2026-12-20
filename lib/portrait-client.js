import { playerUrl } from "./player-mode.js";
let loading;
function loadSegmenter() {
  if (!loading) loading = new Promise((resolve,reject) => {
    const script = document.createElement("script");
    script.src = "/segmentation/selfie_segmentation.js";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  return loading;
}

export async function cutout(source) {
  await loadSegmenter();
  const model = new window.SelfieSegmentation({ locateFile: file => "/segmentation/" + file });
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext("2d");
  model.setOptions({modelSelection:0});
  model.onResults(({segmentationMask}) => {
    ctx.drawImage(segmentationMask,0,0,canvas.width,canvas.height);
    ctx.globalCompositeOperation = "source-in";
    ctx.drawImage(source,0,0);
  });
  try {
    await model.send({image:source});
    const {width,height} = canvas;
    const pixels = ctx.getImageData(0,0,width,height).data;
    let top=height, left=width, right=0;
    for(let y=0;y<height;y+=3) for(let x=0;x<width;x+=3) {
      if (pixels[(y*width+x)*4+3]<160) continue;
      top=Math.min(top,y);
      if(y-top < width*.26) {left=Math.min(left,x);right=Math.max(right,x);}
    }
    if(right-left<width*.06) throw Error();
    const side=Math.min(width,height,Math.max((right-left)*1.95,width*.45));
    return {canvas,zoom:Math.min(width,height)/side,x:(width-left-right)*50/side,y:5-top*100/side+(height/side-1)*50};
  } finally { await model.close(); }
}

export async function readPhoto(file) {
  if (!file || file.size > 15000000 || !/^image\/(jpeg|webp|png)$/.test(file.type)) throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  canvas.width = bitmap.width*ratio;
  canvas.height = bitmap.height*ratio;
  canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas;
}

export function paint(canvas,source,zoom,x,y) {
  const ratio = 512*zoom/Math.min(source.width,source.height);
  const w = source.width*ratio, h = source.height*ratio;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0,0,512,512);
  ctx.drawImage(source,(512-w)/2+x*5.12,(512-h)/2+y*5.12,w,h);
}

export async function photoRequest(data) {
  const response = await fetch(playerUrl("/api/photos"),data ? {
    method:"POST", headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  } : {cache:"no-store"});
  const body = await response.json();
  if (!response.ok) throw Error(body.error);
  return body;
}

export const demoKey = id => "arica:portrait:" + id;
export function demoRows(roster) {
  return roster.flatMap(({id}) => {
    const saved = localStorage.getItem(demoKey(id));
    return saved ? [{player:id,...JSON.parse(saved),status:"ready"}] : [];
  });
}
