import { depth, ceiling } from "./rooms.mjs";

// Indoor forward shading. Textures are display-encoded. Light accumulation
// is linear. GGX uses dielectric F0=0.04 and a Schlick-Smith visibility term.
export const roomFragment = `
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray layers;
uniform highp sampler2D sunDepth;
uniform vec3 eye;
uniform vec4 glass;
uniform vec4 surfaces[32];
in vec3 world;
in vec3 softNormal;
in vec3 tint;
in vec3 uv;
out vec4 col;
const float PI=3.14159265;
const float wall=${depth};
const float ceiling=${ceiling};

float sunlight(vec3 p,float cosine) {
  vec2 chart=(p.xz+glass.xy*(wall-p.y))/vec2(2.*glass.z,ceiling)+vec2(.5,0.);
  if(cosine<=.001||any(lessThan(chart,vec2(0.)))||any(greaterThan(chart,vec2(1.))))return 0.;
  float field=0.;
  vec2 texel=1./vec2(textureSize(sunDepth,0));
  float bias=clamp(.015/cosine,.022,.12);
  for(int j=-1;j<=1;j++){
    for(int i=-1;i<=1;i++){
      vec2 offset=vec2(float(i),float(j))*texel*vec2(.92,1.5);
      field+=step(texture(sunDepth,chart+offset).r,p.y+bias);
    }
  }
  return field/9.;
}
vec3 fresnel(vec3 base,float a){
  return base+(1.-base)*pow(clamp(1.-a,0.,1.),5.);
}
vec3 reflectance(vec3 albedo,vec3 n,vec3 v,vec3 l,float rough,float metal){
  vec3 h=normalize(v+l);
  float nl=max(dot(n,l),0.), nv=max(dot(n,v),.001), nh=max(dot(n,h),0.);
  float a=rough*rough;
  float term=nh*nh*(a*a-1.)+1.;
  float D=a*a/(PI*term*term);
  float k=(rough+1.)*(rough+1.)*.125;
  float visibility=.25/(mix(nl,1.,k)*mix(nv,1.,k));
  vec3 F=fresnel(mix(vec3(.04),albedo,metal),max(dot(v,h),0.));
  return nl*((1.-F)*(1.-metal)*albedo/PI + D*visibility*F);
}
void main(){
  vec3 tex=texture(layers,uv).rgb;
  vec4 prop=surfaces[int(uv.z+.5)];
  vec3 source=tex*tint;
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(dot(softNormal,softNormal)>.15)n=normalize(softNormal);
  vec3 v=normalize(eye-world);
  if(dot(n,v)<0.)n=-n;
  // Screen-space height gradient, in the tangent directions of the surface.
  float lum=dot(tex,vec3(.299,.587,.114));
  vec3 d=normalize(dFdx(world))*dFdx(lum)+normalize(dFdy(world))*dFdy(lum);
  n=normalize(n-d*max(prop.w,0.)*7.);
  if(prop.z>.99){col=vec4(source,1.);return;}
  bool night=glass.w==2., warm=glass.w==1.;
  float rough=clamp(prop.x+.09*(.5-lum),.23,1.);
  vec3 base=pow(max(source,vec3(0.)),vec3(2.2));
  float nearWindow=smoothstep(.0,wall,world.y);
  float sky=max(0.,dot(n,normalize(vec3(.0,1.,.34))));
  float top=max(0.,n.z);
  float y=world.y<4.64?2.91:6.39;
  vec3 delta=vec3(sign(world.x)*glass.z*.48,y,2.60)-world;
  vec3 lamp=normalize(delta);
  float pool=1./(1.+.42*dot(delta,delta));
  vec3 ambient=night?vec3(.27,.29,.34):vec3(.56,.60,.69);
  ambient*=.71+.28*top+.30*nearWindow;
  ambient+=night?vec3(.10,.125,.23)*sky:vec3(.52,.63,.74)*sky*(.74+nearWindow);
  // Approximate contact and bounced light at wall and floor junctions.
  vec3 distances=vec3(glass.z-abs(world.x),min(world.y,wall-world.y),min(world.z,ceiling-world.z));
  vec3 ao=1.-.33*(1.-abs(n))*(1.-smoothstep(vec3(.0),vec3(.32),distances));
  ambient*=ao.x*ao.y*ao.z;
  vec3 color=base*ambient;
  // Broad fabric sheen and an elongated highlight along combed fibres.
  float grazing=pow(1.-clamp(dot(n,v),0.,1.),3.);
  if(prop.w < -1.5){
    vec3 halfVector=normalize(v+normalize(vec3(.35,.68,.74)));
    vec3 tangent=dFdx(world)*dFdy(uv.x)-dFdy(world)*dFdx(uv.x);
    tangent*=inversesqrt(max(1.e-20,dot(tangent,tangent)));
    float a=dot(tangent,halfVector);
    float band=pow(max(0.,1.-a*a),21.);
    color+=vec3(.11,.087,.07)*band*lum*(.15+.85*sky)*(.34+.66*top);
  } else if(prop.w < 0.){
    color+=base*vec3(.17,.085,.055)*(.48+.52*grazing);
  } else if(prop.x>.85 && prop.w>.04) {
    color+=vec3(.029,.033,.039)*(.35+sky)*grazing;
  }
  vec3 strip=night?vec3(1.,.77,.51):vec3(1.,.90,.74);
  color+=strip*pool*(night?9.:2.25)*reflectance(base,n,v,lamp,max(rough,.47),prop.y);
  if(!night){
    vec3 sun=normalize(vec3(glass.x,1.,glass.y));
    float exposure=sunlight(world,dot(n,sun));
    vec3 flux=warm?vec3(13.5,8.35,4.):vec3(6.,5.85,5.55);
    color+=flux*exposure*(prop.w<0.?.37:1.)*reflectance(base,n,v,sun,rough,prop.y);
  }
  // Integrate an approximate window reflection over the material's roughness.
  vec3 r=reflect(-v,n);
  vec2 hit=world.xz+r.xz*(wall-world.y)/max(r.y,.01);
  float blur=.12+rough*rough*3.4;
  float pane=(1.-smoothstep(.0,blur,max(abs(hit.x)-glass.z,abs(hit.y-1.77)-1.26)))*smoothstep(.0,.4,r.y);
  vec3 F=fresnel(mix(vec3(.04),base,prop.y),max(dot(n,v),.0));
  color+=F*(night?.2:1.55)*pane*pow(1.-rough,2.)*vec3(.84,.92,1.);
  // Preserve midtones and roll off sunlit surfaces instead of clipping to white.
  color=color*(1.+color*.145)/(1.+color*.66);
  vec3 result=pow(max(vec3(.0),color),vec3(1./2.2));
  col=vec4(mix(result,source,prop.z),1.);
}`;
