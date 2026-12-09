# Inline the parts into the page: python3 -I build.py [out_dir]
import re,sys,os
S=os.path.dirname(os.path.abspath(__file__))
OUT=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(S)
def inc(name): return open(os.path.join(S,name)).read()
# Where the sign-up card's "Log in" link goes: the id of the section that holds the card.
LOGIN={'landing-v3':'#join'}
for d in ['landing-v3']:
    p=os.path.join(S,d+'.src.html')
    if not os.path.exists(p): continue
    h=open(p).read()
    h=h.replace('/*@parts*/',inc('parts.css')).replace('/*@core*/',inc('core.js'))
    # the page keeps its CSS and script in separate files: /*@inc:v3.css*/, /*@inc:v3.js*/
    h=re.sub(r'/\*@inc:([\w.-]+)\*/',lambda m: inc(m.group(1)),h)
    h=re.sub(r'<!--@(\w+)-->',lambda m: inc(m.group(1)+'.html'),h)
    h=h.replace('{{login}}',LOGIN.get(d,'#signup'))
    open(os.path.join(OUT,d+'.html'),'w').write(h)
    print(d, len(h.encode()))
