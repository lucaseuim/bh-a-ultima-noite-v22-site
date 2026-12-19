shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D tecido : source_color, filter_linear_mipmap,repeat_enable;
uniform sampler2D normal_fibra : hint_normal, filter_linear_mipmap,repeat_enable;
uniform sampler2D arm : filter_linear_mipmap,repeat_enable;
varying vec3 p;
varying vec3 n;
void vertex(){ p=VERTEX;n=NORMAL; }
void fragment(){
 vec2 uv=(abs(n.y)>.6?p.xz:p.xy)*2.6;
 vec2 canais=texture(arm,uv).rg;
 vec2 detalhe=texture(normal_fibra,uv).rg-.5;
 float fibra=texture(tecido,uv).r;
 float costura=1.-smoothstep(.001,.004,abs(abs(p.x)-.196));
 float borda=pow(1.-clamp(abs(dot(NORMAL,VIEW)),0.,1.),3.);
 ALBEDO=vec3(.39,.025,.052)*(.65+fibra*2.2)*(.75+.25*canais.x)*(1.-.3*costura);
 NORMAL_MAP=vec3(.5+detalhe*.53,1.);
 AO=canais.x;
 ROUGHNESS=.54+.38*canais.y;
 SPECULAR=.19;
 EMISSION=vec3(.057,.008,.012)*borda;
}
