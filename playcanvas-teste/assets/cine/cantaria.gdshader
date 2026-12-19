shader_type spatial;
render_mode diffuse_burley,specular_schlick_ggx;
uniform sampler2D pedra:source_color,filter_linear_mipmap,repeat_enable;
uniform sampler2D relevo:hint_normal,filter_linear_mipmap,repeat_enable;
uniform sampler2D arm:filter_linear_mipmap,repeat_enable;
varying vec3 pos;
void vertex(){pos=VERTEX;}
void fragment(){
 vec2 uv=vec2(pos.x+pos.z*.31,pos.y)*.36;
 vec3 mineral=texture(pedra,uv).rgb;
 vec2 cav=texture(arm,uv).rg;
 float junta=smoothstep(.485,.499,abs(fract((pos.y-4.14)/.685)-.5));
 float friso=1.-.26*junta;
 vec3 cor=vec3(.47,.35,.24)*(.55+mineral)*friso;
 ALBEDO=cor;
 AO=cav.r;
 ROUGHNESS=.42+.41*cav.g;
 vec2 n=texture(relevo,uv).rg-.5;
 NORMAL=normalize(NORMAL+mat3(VIEW_MATRIX)*vec3(n*.48,0.));
 EMISSION=vec3(1.0,.56,.23)*COLOR.r*friso*(.43+.5*mineral.r);
}
