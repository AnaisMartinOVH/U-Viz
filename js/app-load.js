// ══ CHARGEMENT DONNEES ══
function applyDataset(data,label){
  datacentres=data;state.explDcId=data[0]?data[0].id:"";state.explRackId="";
  filterState={zone:"",sousZone:"",dcId:""};
  locateInput.value="";acDiv.classList.remove("open");locateResult.classList.remove("visible");
  initFilterBar();
  renderExplore();initPlaceDcOptions();
  suggestionsList.innerHTML="";placeResultsTitle.textContent="Renseignez les criteres puis lancez la recherche";placeResultsTitle.style.color="var(--muted)";
}


