// Shared signage uses labels as well as color, so it still reads without hue.
const routeSign = (c,text,x,y,color='#ffe19b',small=false) => {
 c.save();c.font=(small?'800 15px':'900 18px')+' system-ui';c.textAlign='center';
 const w=c.measureText(text).width+25,h=small?24:31;
 c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,8);
 c.fillStyle='#132823f2';c.strokeStyle=color;c.lineWidth=1.6;c.fill();c.stroke();
 c.fillStyle='#fff4d0';c.fillText(text,x,y+(small?5:6));c.restore();
};
const routeLine = (c,points,color='#f7cb6f',enabled=false) => {
 c.save();c.globalAlpha=enabled?.83:.55;c.setLineDash([7,10]);c.lineCap='round';c.lineJoin='round';
 c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
 c.strokeStyle='#1b2321';c.lineWidth=6;c.stroke();c.strokeStyle=color;c.lineWidth=2.5;c.stroke();c.restore();
};
const routeEdge = (c,x,y,w,color='#ffe18f') => {
 c.save();c.lineWidth=2;c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=5;
 for(const z of [x,x+w]){c.beginPath();c.moveTo(z,y+11);c.lineTo(z,y);c.lineTo(z+(z===x?12:-12),y);c.stroke()}
 c.restore();
};
