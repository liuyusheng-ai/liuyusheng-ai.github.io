export const vertex=`
varying vec3 w,N,pos;
uniform float jet,front,power,breath;
void main(){
 vec3 p=position;
 #ifdef HAIR
 float a=breath*clamp((.645-length(p.xz))/.532,0.,1.);
 p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
 #endif
 #ifdef LAKE
 float r=length(p.xz);
 p.y+=jet*exp(-r*r*17.)+.047*power*sin(14.*(r-front))*exp(-abs(r-front)*1.3);
 #endif
 pos=p;
 #ifdef USE_INSTANCING
 p=(instanceMatrix*vec4(p,1.)).xyz;
 #endif
 vec4 world=modelMatrix*vec4(p,1.);
 w=world.xyz;
 N=normalMatrix*normal;
 gl_Position=projectionMatrix*viewMatrix*world;
}`
const env=`
varying vec3 w,N,pos;
uniform float time,scan;
float sq(float x){return x*x;}
float band(float x,float width,float softness){return 1.-smoothstep(width,width+softness,abs(x));}
vec3 studio(vec3 r,float b){
 float u=r.x+.37*r.y-.19*r.z;
 float v=r.y-.31*r.x;
 float l=.119+.28*smoothstep(-.7,.8,v)+.14*r.z;
 l+=.65*band(u+.76,.12,b)+.58*band(u-.39,.052,b)+.4*band(v-.8,.18,b);
 l+=.48*band(v+.59,.036,b)+.47*band(u-.82,.022,b);
 l*=1.-.88*band(u+.14,.113,b);
 l*=1.-.77*band(v+.29,.044,b);
 return vec3(.045,.081,.146)+l*vec3(.93,.996,1.06);
}
`
export const metal=env+`
uniform sampler2D grooves,perlage,contact;
uniform mat4 inverseRoot,lightSpace;
uniform sampler2D occluders;
uniform float shadowOn;
uniform vec3 tint;
uniform float finish,kind;
void main(){
 vec3 n=normalize(N),V=normalize(mat3(viewMatrix)*(cameraPosition-w));
 vec3 q=(inverseRoot*vec4(w,1.)).xyz;
 vec2 uv=vec2(q.x,-q.z);
 float az=abs(n.z);
 float b=finish;
 float ao=1.;
 if(kind==1.||kind==2.){
  vec3 tex=kind==1.?texture2D(grooves,uv*.85).rgb:texture2D(perlage,uv*.54).rgb;
  n=normalize(n+vec3((tex.xy-.5)*1.55,0.));
  b=tex.z;
  if(kind==2.)ao=texture2D(contact,uv/6.+.5).r*.65;
 }
 vec3 R=reflect(-V,n);R.xy+=vec2(.18*uv.x,.13*uv.y);
 vec3 color=(studio(R,b)+b*.62+.025)*tint;
 color*=mix(.73,1.,smoothstep(-.04,.6,q.y));
 color+=.13*pow(max(0.,1.-dot(n,V)),3.);
 if(kind==3.)color=vec3(.89,.36,.52)+.37*studio(R,.035)-vec3(.06,.19,.1)*az+.3*band(R.y-.25,.06,.14);
 if(kind==4.)color=tint;
 if(kind==5.)color=.38*tint+.73*color;
 if(kind==6.)color=vec3(.09,.39,.83)+studio(R,.04)*.58;
 if(shadowOn>.5){
  vec3 shadowCoord=(lightSpace*vec4(w,1.)).xyz*.5+.5;
  float shade=0.;
  for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){
   float z=texture2D(occluders,shadowCoord.xy+vec2(float(j),float(k))*.00116).r;
   shade+=smoothstep(.0009,.0026,shadowCoord.z-z);
  }
  color*=1.-.046*shade;
 }
 color*=ao;
 if(kind!=4.&&kind!=3.){
  color=1.04*(1.-exp(-color*1.47));
  color+=.13*smoothstep(vec3(.82),vec3(1.42),color);
 }
 float f=smoothstep(scan-.035,scan+.035,q.y-q.z);
 vec3 paper=mix(vec3(.08,.32,.72),vec3(.88,.95,1.),smoothstep(.46,.88,az));
 if(kind!=6.)color=mix(color,paper,f);
 gl_FragColor=vec4(color,1.);
}`
export const glass=env+`
void main(){
 vec3 v=normalize(mat3(viewMatrix)*(cameraPosition-w)),n=normalize(N);
 vec3 r=reflect(-v,n);
 float a=band(r.x+.58*r.y+.64,.06,.31)*.19+band(r.x+.58*r.y-.53,.014,.07)*.12;
 gl_FragColor=vec4(.82,.944,1.,a+.034);
}`
export const drop=env+`
void main(){
 vec3 n=normalize(N),v=normalize(mat3(viewMatrix)*(cameraPosition-w));
 if(!gl_FrontFacing)n=-n;
 float f=clamp(dot(v,n),0.,1.);
 vec3 ray=refract(-v,n,.7502);
 vec3 back=normalize(-n+2.*dot(ray,n)*ray);
 vec3 t=refract(ray,back,1.333);
 vec3 r=reflect(-v,n);
 float h=-t.y+.075*sin(t.x*3.)+.11;
 vec3 c=mix(vec3(.2,.48,.78),vec3(.84,.952,1.),smoothstep(-.68,.03,h));
 c=mix(c,vec3(.33,.63,.92),smoothstep(.025,1.,h));
 c+=band(h,.014,.073)*.12;
 c-=vec3(.15,.115,.068)*band(h+.072,.004,.042);
 c*=.47+.55*smoothstep(.09,.6,f);
 c+=studio(r,.056)*(.075+.68*pow(1.-f,3.));
 c+=band(r.x+.47*r.y+.39,.065,.04)*smoothstep(.05,.43,r.y)*.55;
 c+=band(r.x+.47*r.y-.72,.012,.023)*.47;
 c+=band(f-.23,.008,.038)*vec3(.38,.5,.6);
 gl_FragColor=vec4(c*.94,1.);
}`
export const water=env+`
uniform sampler2D mirror,waves;
uniform vec2 resolution;
uniform float front,power,jet,reflection,shadow;
void main(){
 vec2 p=w.xz;
 float d=length(p),x=d-front;
 vec2 m=texture2D(waves,p/18.+.5).rg-.5;
 float l=length(w-cameraPosition);
 vec2 g=vec2(sin(p.x*4.+p.y*2.+time),sin(6.*p.y+time*.6+sin(p.x*3.)));
 g+=.33*vec2(sin(27.*p.y+time),sin(31.*p.x+g.x));
 float s=power*.43*cos(14.*x)*exp(-abs(x)*1.49)-jet*34.*d*exp(-17.*d*d);
 s+=.044*cos(12.*d-time*3.)*exp(-abs(d-1.64))*smoothstep(.4,1.,d);
 vec3 n=normalize(vec3(-s*p/max(.001,d)+g*.006+m*.31,1.).xzy);
 vec3 i=normalize(w-cameraPosition);
 vec3 r=reflect(i,n),t=refract(i,n,.75);
 float fr=.02+.98*pow(1.-clamp(dot(n,-i),0.,1.),5.);
 vec3 sky=mix(vec3(.975,.992,1.),vec3(.38,.635,.92),smoothstep(.0,.56,r.y));
 vec3 under=mix(vec3(.73,.885,1.),vec3(.26,.53,.84),smoothstep(.55,.99,-t.y));
 vec3 c=mix(under,sky,.26+.65*fr);
 c+=.065*sin(10.*t.y+2.*t.x)+.15*band(r.y-.15,.018,.06);
 c-=.19*band(r.y+.008,.025,.08);
 c+=.15*band(r.y+.25*r.x-.42,.008,.04);
 c-=shadow*.22*exp(-.13*d*d);
 vec2 uv=gl_FragCoord.xy/resolution;
 vec4 reflected=texture2D(mirror,uv+n.xz*vec2(.048,-.17));
 c=mix(c,reflected.rgb/max(.01,reflected.a),reflection*reflected.a*(.28+.47*fr));
 float fade=1.-smoothstep(19.,48.,l);gl_FragColor=vec4(mix(c,vec3(.91,.955,.998),smoothstep(10.,35.,l))*fade,fade);
}`
