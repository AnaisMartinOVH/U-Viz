// ══ CHARGEMENT DONNEES ══
function applyDataset(data,label){
  datacentres=data;state.explDcId=data[0]?data[0].id:"";state.explRackId="";
  filterState={zone:"",sousZone:"",dcId:""};
  document.getElementById("dsBadge").textContent=label;
  locateInput.value="";acDiv.classList.remove("open");locateResult.classList.remove("visible");
  initFilterBar();
  renderExplore();initPlaceDcOptions();
  suggestionsList.innerHTML="";placeResultsTitle.textContent="Renseignez les criteres puis lancez la recherche";placeResultsTitle.style.color="var(--muted)";
}
document.getElementById("loadSampleButton").addEventListener("click",function(){applyDataset(testDataGZ,"Parc G1-G4");});
document.getElementById("loadTestButton").addEventListener("click",function(){applyDataset(testDataGZ,"Parc G1-G4");});
document.getElementById("importDataButton").addEventListener("click",function(){document.getElementById("importDataInput").click();});
document.getElementById("importDataInput").addEventListener("change",function(){
  var file=this.files&&this.files[0];if(!file)return;
  var reader=new FileReader();
  reader.onload=function(e){try{var p=JSON.parse(e.target.result);if(!Array.isArray(p)||p.length===0)return;applyDataset(p,"Fichier: "+file.name);}catch(err){}document.getElementById("importDataInput").value="";};
  reader.readAsText(file);
});

