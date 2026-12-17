try{
  const {MODES}=await import('../shared/modes.mjs');
  const {roster,mapIds}=await import('../shared/rules.mjs');
  console.log('Настройки приняты. Танков '+roster.length+', карт '+mapIds.length+', режимов '+Object.keys(MODES).length+'.');
}catch(e){
  console.error('Проверьте shared/settings.json. '+e.message);
  process.exitCode=1;
}
