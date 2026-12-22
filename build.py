import os
src='src'; r=lambda f: open(os.path.join(src,f),encoding='utf-8').read()
shell=r('shell.html')
html=(shell.replace('/*STYLE*/',r('style.css')).replace('/*CORE*/',r('core.js'))
  .replace('/*COMMON*/',r('common.js')).replace('/*DEMO*/',r('demo.js')).replace('/*SP*/',r('sp.js')).replace('/*SM*/',r('sm.js')).replace('/*ADMIN*/',r('xlsx.js')+'\n'+r('admin.js')+'\n'+r('insights.js')))
assert html.count('__SAMPARK_PAGE__')==1
os.makedirs('dist/apps-script',exist_ok=True)
open('dist/index.html','w',encoding='utf-8').write(html)
open('dist/apps-script/index.html','w',encoding='utf-8').write(html)
open('dist/apps-script/Code.gs','w',encoding='utf-8').write(r('core.js')+'\n\n'+r('gas.js'))
print(len(html), 'bytes')
