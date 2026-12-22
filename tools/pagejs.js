// the page's script as one string: the inline scripts and js/*.js files of patente-web.html, in page order
const fs=require('fs'),path=require('path');
module.exports=function pageJs(htmlPath){
  const html=fs.readFileSync(htmlPath,'utf8'),dir=path.dirname(htmlPath),out=[];
  const re=/<script(?:\s+src="([^"]+)")?\s*>([\s\S]*?)<\/script>/g;let m;
  while((m=re.exec(html))){if(m[1]){if(/^https?:/.test(m[1]))continue;out.push(fs.readFileSync(path.join(dir,m[1]),'utf8'));}else if(/"use strict"/.test(m[2]))out.push(m[2]);}
  return out.join('\n').replace(/^"use strict";\n/gm,'');
};
