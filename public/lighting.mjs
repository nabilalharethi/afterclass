// Orthographic light projection, sheared so that a vertical distance of one
// metre moves a shadow by -sun.xy metres on a horizontal surface.
export const sunVS = `#version 300 es
layout(location=0) in vec3 position;
layout(location=2) in vec3 data;
uniform vec3 shadowArea;
uniform vec2 sun;
uniform float pixels;
flat out float crown;
void main(){
  vec2 p=position.xy-shadowArea.xy-sun*(position.z-10.);
  gl_Position=vec4(2.*p/shadowArea.z,-position.z/96.,1.);
  gl_PointSize=clamp(data.x*pixels,1.,512.);
  crown=data.z;
}`;
export const sunFS = `#version 300 es
precision highp float;
flat in float crown;
void main(){
  if(crown==3. && distance(gl_PointCoord,vec2(.5))>.45)discard;
}`;

const noise = `
uniform sampler2D noiseMap;
float grain(vec2 p){return texture(noiseMap,p/256.).r;}
float cloud(vec2 p) {
  return .47*grain(p)+.26*grain(p*2.15)+.17*grain(p*4.32)+.1*grain(p*10.4);
}
vec3 haze(float mode) {
  return mode==1. ? vec3(1.,.839,.657) : mode==2. ? vec3(.83,.86,.89) : vec3(.83,.89,.93);
}
`;
export const skyVS = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  gl_Position=vec4(uv,0.,1.);
}`;
export const skyFS =
  `#version 300 es
precision highp float;
in vec2 uv;
uniform vec3 light;
uniform vec4 angle;
out vec4 outColor;
` +
  noise +
  `
void main(){
  float el=atan(uv.y*angle.z*angle.w*.5)+angle.y-1.570796;
  vec2 dir=vec2(atan(uv.x*angle.z*.5)-angle.x,el);
  vec3 sky= light.z==2. ? vec3(.58,.65,.71) : light.z==1. ? vec3(.38,.57,.79) : vec3(.26,.55,.81);
  float veil=smoothstep(.46,.79,.69*cloud(dir*vec2(5.,11.)+52.)+.31*cloud(dir*vec2(34.,62.)+12.));
  sky=mix(sky,vec3(1.,.99,.98),.70*veil);
  outColor=vec4(mix(haze(light.z),sky,smoothstep(-.05,.47,el)),1.);
}`;

export const sceneVS = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 color;
layout(location=2) in vec3 data;
uniform vec3 center;
uniform vec4 turn;
uniform vec3 scal;
uniform float pixels;
out vec3 rgb;
out vec2 uv;
flat out float kind;
out vec3 offset;
out float fog;
void main(){
 vec3 d=position-center;
 vec2 p=vec2(dot(d.xy,turn.xy*vec2(1.,-1.)),dot(d.xy,turn.yx));
 float depth=p.y*turn.w+d.z*turn.z;
 float denom=1.-scal.z*depth;
 gl_Position=vec4(p.x*scal.x,(d.z*turn.w-p.y*turn.z)*scal.y,-.038*scal.z*depth,denom);
 gl_PointSize=clamp(data.x*pixels/max(.03,denom),1.,640.);
 rgb=color;uv=data.xy;kind=data.z;offset=d;
 fog=clamp(-depth*scal.z*.22,0.,.87);
}`;

export const sceneFS =
  `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 rgb;
in vec2 uv;
flat in float kind;
in vec3 offset;
in float fog;
uniform sampler2D basemap;
uniform sampler2D detail;
uniform sampler2DShadow shade;
uniform vec3 region;
uniform vec3 center;
uniform vec3 shadowArea;
uniform vec3 light;
uniform vec3 scal;
uniform vec4 turn;
out vec4 outColor;
` +
  noise +
  `
float direct(vec3 world, float incidence) {
  if(light.z==2. || incidence<=0.)return 0.;
  vec2 q=(world.xy-shadowArea.xy-light.xy*(world.z-10.))/shadowArea.z+.5;
  float edge=min(min(q.x,q.y),min(1.-q.x,1.-q.y));
  if(edge<=0.)return 1.;
  float pixel=1./float(textureSize(shade,0).x);
  float bias=.035+min(2.4,1.8/max(.1,incidence)-1.)*pixel*shadowArea.z;
  float depth=.5-(world.z+bias)/192.;
  vec2 t=vec2(.82,.39)*pixel;
  float lit= texture(shade,vec3(q+t,depth)) + texture(shade,vec3(q-t,depth))
           + texture(shade,vec3(q+vec2(-t.y,t.x),depth)) + texture(shade,vec3(q+vec2(t.y,-t.x),depth));
  return mix(1.,lit*.25,smoothstep(0.,.065,edge));
}
// Antialiased joints in stone, brick and standing-seam metal.
float seam(vec2 p,vec2 width){
  vec2 d=abs(fract(p+.5)-.5), fw=max(fwidth(p),vec2(.0001));
  vec2 v=(1.-smoothstep(width,width+fw,d))*clamp(width/fw*3.,0.,1.);
  return max(v.x,v.y);
}
vec3 facade(vec3 c,vec2 st,vec3 view) {
  bool ribbon=kind==7.;
  vec2 gap=abs(fract(uv)-.5),fw=fwidth(uv);
  vec2 limit=ribbon?vec2(.43,.285):vec2(.30,.298);
  vec2 edge=1.-smoothstep(limit,limit+fw,gap);
  float pane=edge.x*edge.y*(1.-smoothstep(.42,1.3,fw.x));
  float frame=seam(vec2(uv.x+.5,uv.y+.32),vec2(.017,.018));
  float tint=grain(floor(uv)+.5);
  vec3 glass=mix(vec3(.12,.19,.228),vec3(.46,.56,.61),.38*tint+.48*(1.-fract(uv.y))+.16*abs(view.z));
  glass=mix(glass,vec3(.90,.73,.45),.51*smoothstep(.92,.98,tint));
  vec2 brick=st*vec2(3.9,12.);
  brick.x+=step(.5,fract(brick.y*.5))*.5;
  c*=.98+.08*grain(st)-.135*seam(brick,vec2(.027,.043));
  if(ribbon) c*=1.-.18*seam(vec2(0.5,uv.y-.1),vec2(0.,.045));
  // Individual clay tones, recessed window reveals and reflected tree line
  // only at close range. At map scale the original footprint stays legible.
  if(scal.z>.02){
    float cell=grain(floor(brick)+.5);
    c*=.93+cell*.145;
    vec2 inset=limit-gap;
    float rim=min(inset.x,inset.y);
    float aa=clamp(max(fw.x,fw.y),.002,.08);
    float lip=1.-smoothstep(.007,.012+aa,abs(rim+.011));
    float interior=smoothstep(.002,.047+aa,rim);
    c=mix(c,vec3(.69,.66,.61),.65*lip);
    float foliage=cloud((view.xy+view.z*.4)*25.+floor(uv)*.017);
    float skyline=smoothstep(-.06,.08,-view.z+.33*(foliage-.5));
    vec3 reflection=mix(vec3(.18,.24,.21)*(.75+foliage),haze(light.z),skyline);
    glass=mix(glass,reflection,.18+.12*abs(view.z));
    glass*=.52+.48*interior;
    glass+=.08*smoothstep(.13,.25,fract(uv.y));
  }
  return mix(c,glass+frame*.15,pane);
}
vec3 glazing(vec3 view,vec3 normal){
  vec3 r=reflect(-view,normal);
  float shift=grain(floor(uv)+.5)-.5;
  vec2 p=vec2(r.x-r.y*.35,r.z+shift*.028);
  float trees=cloud(p*vec2(21.,15.)+37.);
  float horizon=smoothstep(-.16,.11,p.y+(trees-.5)*.37);
  vec3 sky=mix(haze(light.z),vec3(.38,.62,.78),smoothstep(.0,.48,p.y));
  vec3 reflection=mix(vec3(.135,.22,.21)+trees*.31,sky,horizon);
  float opposite=smoothstep(.03,.07,-p.y+.13*trees);
  float reflectedWindow=step(.24,fract(p.x*23.))*step(.42,fract(7.*p.y));
  reflection=mix(reflection,mix(vec3(.51,.32,.28),vec3(.29,.39,.45),reflectedWindow),opposite*.47);
  // Hints of lit shelves and ceiling strips behind the reflected treeline.
  vec2 room=vec2(uv.x*2.+view.x*1.1,uv.y*5.+view.z*2.);
  float books=grain(vec2(floor(room.x*11.)+.5,floor(room.y)+.5));
  float shelf=seam(room,vec2(.042,.065));
  float lamps=smoothstep(.84,.9,uv.y)*(1.-smoothstep(.91,.934,uv.y))*step(.58,fract(room.x*.7));
  vec3 behind=vec3(.112,.147,.17)+vec3(.36,.245,.14)*(books+.4*shelf)*step(.32,grain(floor(uv*.5)+.5))+lamps*vec3(.85,.67,.40);
  return mix(behind,reflection,.49+.18*uv.y+.25*(1.-abs(dot(normal,view))))+shift*.127;
}
void main(){
 vec3 world=offset+center;
 vec3 view=normalize(vec3(turn.yx*turn.w,turn.z)-offset*scal.z);
 vec3 normal=normalize(cross(dFdx(offset),dFdy(offset)));
 if(dot(normal,view)<0.)normal=-normal;
 vec3 c=rgb;
 vec2 st=vec2(world.x*normal.y-world.y*normal.x,world.z);
 if(kind==0.){
   vec2 local=(uv-region.xy)/region.z;
   vec3 base=texture(basemap,(uv-vec2(5600.,6760.))/2080.).rgb;
   vec3 finer=texture(detail,local).rgb;
   vec2 weight=smoothstep(vec2(0.),vec2(.035),min(local,1.-local));
   c*=mix(base,finer,weight.x*weight.y);
   if(turn.w==0.){outColor=vec4(c,1.);return;}
   vec2 p=world.xy-vec2(6591.,7731.);
   vec2 stone=vec2(p.x-p.y*.125,p.y+p.x*.125)*1.78;
   float lawn=smoothstep(.028,.075,c.g-c.r);
   float paving=seam(stone,vec2(.011));
   c*=.91+.18*cloud(uv*vec2(.45,1.2))+.12*(grain(uv*12.)-.5);
   c*=1.-(1.-lawn)*(.14*paving+.07*(grain(floor(stone)+.5)-.5));
   c*=1.+lawn*(.18*(grain(uv*.12)-.5)+.22*(cloud(uv*1.7)-.5));
 }else if(kind==3.){
    vec2 p=gl_PointCoord*2.-1.;
    vec2 sampleAt=p*uv.y+world.xy;
    float leaves=grain(sampleAt*3.)*.52+grain(sampleAt*13.)*.48;
    float fleck=.7*cloud(sampleAt)+.3*leaves;
    float l=dot(p,p);if(l>.85+.97*(fleck-.5))discard;
    vec2 n=vec2(dot(p,turn.xy),dot(p,vec2(-turn.y,turn.x)));
    normal=normalize(vec3(n.x,n.y*.76,.49-.80*p.y));
    c*=clamp(1.05-.24*l+(fleck-.5)*.77+(leaves-.5)*.31,.48,1.32);
 }else if(kind==2.||kind==7.){
    c=facade(c,st,view);
 }else if(kind==4.){
    c=glazing(view,normal);
 }else if(kind==5.){
    c*=1.-.28*seam(st*vec2(2.4,6.),vec2(.014,.025));
 }else if(kind==6.){
    vec2 metal=vec2(world.x-world.y*.125,world.y+world.x*.125);
    c*=.945+.11*grain(metal*.35)-.16*seam(metal*vec2(1.35,.17),vec2(.028,.009));
 }else if(kind==9. || kind==10.){
   vec2 threads=uv*vec2(128.,67.);
   float weave=grain(threads)-.5;
   float crease=sin(uv.y*23.+sin(uv.x*12.56+uv.y)*2.1);
   c*=kind==10.?1.09+.44*(grain(threads*vec2(.75,.15))-.5):1.+.18*weave+.035*crease;
   c+=.055*pow(1.-clamp(dot(normal,view),0.,1.),3.);
 }else c*=.965+.07*grain(world.xy+world.z);
 if(kind==8.) {
   float dist=length(vec2((uv.x-.39)*1.57,uv.y*4.45));
   outColor=vec4(c,(1.-smoothstep(.42,1.,dist))*(light.z==2.?.20:.45));
   return;
 }
 float incidence=max(0.,dot(normal,normalize(vec3(light.xy,1.))));
 float sun=direct(world,incidence)*sqrt(incidence);
 vec3 fill=vec3(.645,.70,.79)*(.91+.09*max(0.,normal.z));
 vec3 beam=light.z==1.?vec3(.68,.425,.195):vec3(.485,.418,.288);
 if(light.z==1.)fill*=.85;
 if(light.z==2.)fill=vec3(.88,.9,.925)*(.83+.16*max(0.,normal.z));
 if(kind==4.){fill+=vec3(.13,.13,.115);beam*=.60;}
 c*=fill+beam*sun;
 outColor=vec4(mix(c,haze(light.z),fog),1.);
}`;

// Restore static colour and depth before each replay frame. This keeps the
// moving figures behind trees, benches and signs without redrawing the city.
export const backdropFS = `#version 300 es
precision highp float;
uniform sampler2D background;
uniform highp sampler2D depth;
in vec2 uv;
out vec4 outColor;
void main(){
  vec2 p=uv*.5+.5;
  outColor=texture(background,p);
  gl_FragDepth=texture(depth,p).r;
}`;
