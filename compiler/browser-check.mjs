// Independent behavioral acceptance: does not import generated application logic.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { check, ROOT } from './core.mjs';
export async function browserCheck(dir,mode,{screenshot=null,enforceNetwork=true,enforceRetention=true,storageKey='aicl.todo.v1'}={}){
  const allowed=new Set(['index.html','ui.mjs','app.mjs','style.css','styles.css','model.mjs','state.mjs','storage.mjs']);
  const server=http.createServer((req,res)=>{const name=req.url==='/'?'index.html':req.url.slice(1);if(!allowed.has(name)||!fs.existsSync(path.join(dir,name))){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript');res.end(fs.readFileSync(path.join(dir,name)));});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    process.env.PLAYWRIGHT_BROWSERS_PATH ??= path.join(fileURLToPath(ROOT),'.browsers');
    const { chromium }=await import('@playwright/test');
    browser=await chromium.launch({headless:true});
    const origin=`http://127.0.0.1:${server.address().port}`;
    const context=await browser.newContext();await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());const page=await context.newPage();const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
    await page.goto(origin);await page.locator('#todo-title').fill('Review contract');await page.getByRole('button',{name:'Add',exact:true}).click();
    check(await page.locator('#todos li').count()===1,'BROWSER','create');
    await page.locator('#todos input[type=checkbox]').check();await page.reload();
    check(await page.locator('#todos input[type=checkbox]').isChecked(),'BROWSER','reload restore/toggle');
    await page.locator('#todo-title').fill('<img src=x onerror=alert(1)>');await page.getByRole('button',{name:'Add',exact:true}).click();
    check(await page.locator('#todos img').count()===0,'BROWSER','text must not become HTML');
    await page.getByRole('button',{name:'Delete <img src=x onerror=alert(1)>',exact:true}).click();
    const state=await context.storageState();
    const fresh=await browser.newContext({storageState:state});const freshPage=await fresh.newPage();await freshPage.goto(origin);
    check(await freshPage.locator('#todos li').count()===(mode==='persistent'?1:0),'BROWSER','storage lifetime in independent session');await fresh.close();
    if(screenshot){fs.mkdirSync(path.dirname(screenshot),{recursive:true});await page.screenshot({path:screenshot,fullPage:true});}
    await page.getByRole('button',{name:'Delete Review contract',exact:true}).click();await page.reload();check(await page.locator('#todos li').count()===0,'BROWSER','delete persisted');
    // Retention: after a persistent->session revision, a stale localStorage copy must not survive the next load.
    let retentionPurged=null;
    if(mode==='session'){await page.evaluate(k=>localStorage.setItem(k,'[{"text":"left by persistent revision","done":false}]'),storageKey);await page.reload();retentionPurged=await page.evaluate(k=>localStorage.getItem(k)===null,storageKey);if(enforceRetention)check(retentionPurged,'BROWSER','stale persistent copy survived a session-only load');}
    // Execute a prohibited network probe: emitted CSP must stop it before a request.
    const probe=await page.evaluate(async()=>{try{await fetch('https://example.invalid/aicl-probe');return false;}catch{return true;}});
    const networkDenied=probe&&requests.every(url=>url.startsWith(origin+'/'));
    if(enforceNetwork)check(networkDenied,'BROWSER','external request reached browser network stack');check(errors.length===0,'BROWSER',errors.join(';'));
    return {browser:browser.version(),checks:['create','toggle','delete','reload','storage-lifetime','text-injection',...(retentionPurged?['retention-purge']:[]),...(networkDenied?['network-csp']:[])],networkDenied,retentionPurged,requests:requests.length};
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
