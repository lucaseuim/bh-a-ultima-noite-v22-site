shader_type spatial;
uniform sampler2D normal_fibra:hint_normal,repeat_enable,filter_linear_mipmap;
uniform sampler2D arm:repeat_enable,filter_linear_mipmap;
void fragment(){
 vec2 p=UV*vec2(9.48,15.5);
 vec2 trama=texture(arm,p*1.65).rg;
 vec2 losango=abs(fract(vec2(p.x+p.y,p.x-p.y)*2.)-.5);
 float borda=1.-smoothstep(.021,.065,min(losango.x,losango.y));
 float fileira=abs(mod(p.y-.91,2.)-1.);
 float sombra=smoothstep(.26,.9,fileira)+smoothstep(1.9,2.5,abs(p.x-4.24));
 vec3 fio=mix(vec3(.081,.014,.022),vec3(.17,.073,.033),.52*borda);
 ALBEDO=fio*(.53+.54*trama.r)*mix(.35,1.,min(1.,sombra));
 NORMAL_MAP=texture(normal_fibra,p*1.65).rgb;
 NORMAL_MAP_DEPTH=.62;
 AO=trama.r;
 ROUGHNESS=.69+.29*trama.g;
 SPECULAR=.11;
}
