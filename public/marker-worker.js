importScripts('./vendor/aruco/cv.js','./vendor/aruco/aruco.js','./vendor/aruco/svd.js','./vendor/aruco/posit1.js');
const detector=new AR.Detector();
self.onmessage=({data})=>{
  try {
    const {pixels,width,height,focal,id}=data;
    const marker=detector.detect({data:new Uint8ClampedArray(pixels),width,height}).find(m=>m.id===id);
    if(!marker){postMessage({pose:null});return;}
    const corners=marker.corners.map(p=>({x:p.x-width/2,y:height/2-p.y}));
    const pose=new POS.Posit(1,focal).pose(corners);
    postMessage({pose:Number.isFinite(pose.bestError)&&pose.bestError<4?{rotation:pose.bestRotation,error:pose.bestError}:null});
  }catch(e){postMessage({pose:null,error:e.message});}
};
