const {app,BrowserWindow}=require('electron');
const mode=process.argv[2] || 'default';
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,webPreferences:{autoplayPolicy:'no-user-gesture-required'}});
 let crashed=false;
 w.webContents.on('render-process-gone',(_,details)=>{crashed=true;console.log(details);});
 await w.loadURL('data:text/html,Audio test');
 const options=mode==='48000'?{sampleRate:48000,latencyHint:'playback'}:mode==='44100'?{sampleRate:44100,latencyHint:'playback'}:{latencyHint:'playback'};
 await w.webContents.executeJavaScript(`window.ctx=new AudioContext(${JSON.stringify(options)});const g=ctx.createGain();g.gain.value=0;g.connect(ctx.destination);ctx.resume();`);
 await new Promise(r=>setTimeout(r,1200));
 if(crashed) {app.exit(1);return;}
 console.log(await w.webContents.executeJavaScript('({state:ctx.state,rate:ctx.sampleRate,time:ctx.currentTime})'));
 app.exit(0);
}).catch(error=>{console.error(error);app.exit(1)});
