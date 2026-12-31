'use strict';
// Exploratory warning policy chosen after looking at Paris 4.
// This checks compatibility, never the authenticity of a stroke.
function screen(m){
  if(m.n<256||m.hh+m.hl<16||m.hh+m.lh<16)return 'insufficient evidence';
  if(m.dice<0.4)return 'poor agreement';
  return 'passed';
}
module.exports={screen};
