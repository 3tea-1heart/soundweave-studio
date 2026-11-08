const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path');
app.setPath('userData',path.resolve('work/storage-test-profile'));
app.whenReady().then(async()=>{
 const w=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}});
 try{
  await w.loadFile(path.resolve('work/storage-test.html'));
  const result=await w.webContents.executeJavaScript(`(async()=>{
    ${fs.readFileSync('work/storage-bundle.js','utf8')}
    const p={name:'original',audioAssets:[{id:'test-a',data:btoa('audio-bytes'),name:'clip'}]};
    await new Storage.RecoveryStore().save(p);
    const loaded=await new Storage.RecoveryStore().load();
    if(loaded.audioAssets[0].data!==p.audioAssets[0].data)throw Error('missing PCM');
    const s=new Storage.RecoveryStore();const first=s.save({...p,name:'first'});const last=s.save({...p,name:'last'});await Promise.all([first,last]);
    if((await new Storage.RecoveryStore().load()).name!=='last')throw Error('save ordering');
    return 'PASS real IndexedDB: binary asset restore, reopening connection, ordered saves';
  })()`);
  fs.writeFileSync('work/storage-result.json',JSON.stringify({ok:true,result}));console.log(result);app.exit(0);
 }catch(e){fs.writeFileSync('work/storage-result.json',JSON.stringify({ok:false,error:String(e)}));console.error(e);app.exit(1);}
});
