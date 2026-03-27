/* ═══════════════════════════════════════════════════════════════════════
   rack-types.js  —  Compact port-mapping definitions (Phase 3)
   ─────────────────────────────────────────────────────────────────────
   Instead of enumerating every port in a lookup table (89 KB),
   we use generator formulas (~4 KB).  Each formula is a pure function
   of the U position.  The public API is unchanged:
     rackTypePortMapping[key].mapPortByU(u) → port string
     rackTypePortMapping[key].capacityU
     rackTypePortMapping[key].label
     rackTypePortMapping[key].halfUSlots  (optional, for 0.5U racks)
   ═══════════════════════════════════════════════════════════════════════ */

var rackTypePortMapping = (function(){
  // ── Port formula builders ──────────────────────────────────────────
  // Each returns a mapPortByU(u) function.

  /** flat: port = u  (fallback "??") */
  function flat(fb){
    fb=fb||"??";
    return function(u){return(u>=1)?String(u):fb;};
  }

  /** slash2_flat: port = "1/u"  (e.g. 1/1, 1/2 … 1/48) */
  function slash2flat(fb){
    fb=fb||"??";
    return function(u){return(u>=1)?"1/"+u:fb;};
  }

  /** Ethernet slot/subport, 4 subports per slot.
   *  startSlot = first slot number (e.g. 15), prefix = "Ethernet" or ""
   *  port = prefix + (startSlot + floor((u-1)/4)) + "/" + ((u-1)%4 + 1)   */
  function ethSlot4(startSlot,prefix,fb){
    prefix=prefix||"Ethernet";fb=fb||"??";
    return function(u){
      if(u<1)return fb;
      var s=startSlot+Math.floor((u-1)/4), p=(u-1)%4+1;
      return prefix+s+"/"+p;
    };
  }

  /** Ethernet slot/subport, 2 subports per slot (odd: 1,3).
   *  startSlot = first slot, prefix = "Ethernet" or ""
   *  port = prefix + (startSlot + floor((u-1)/2)) + "/" + (1 + 2*((u-1)%2))  */
  function ethSlot2odd(startSlot,prefix,fb){
    prefix=prefix||"";fb=fb||"??";
    return function(u){
      if(u<1)return fb;
      var s=startSlot+Math.floor((u-1)/2), p=1+2*((u-1)%2);
      return prefix+s+"/"+p;
    };
  }

  /** Arista 3-level: Ethernet1/slot/subport, 4 subports per slot */
  function arista3(startSlot,fb){
    fb=fb||"E1/?/?";
    return function(u){
      if(u<1)return fb;
      var s=startSlot+Math.floor((u-1)/4), p=(u-1)%4+1;
      return "Ethernet1/"+s+"/"+p;
    };
  }

  /** Mellanox slot/subport dense: 4 subports per slot from startSlot */
  function mellanoxDense(startSlot,fb){
    fb=fb||"?/??";
    return function(u){
      if(u<1)return fb;
      var s=startSlot+Math.floor((u-1)/4), p=(u-1)%4+1;
      return s+"/"+p;
    };
  }

  // ── Factory: build a rack-type entry ───────────────────────────────
  function rt(label,capU,mapFn,halfU){
    var o={label:label,capacityU:capU,mapPortByU:mapFn};
    if(halfU)o.halfUSlots=true;
    return o;
  }

  // ── Build the mapping object ───────────────────────────────────────
  var m={};

  // ══════ Hand-crafted types (G4 zone, named patterns) ══════

  // 96U Arista 3-level slots 7-30
  m.TYPE_96U_ARISTA_E1     = rt("96U \u2014 Arista Ethernet1/X/Y (1962)",96,arista3(7,"E1/?/?"),true);
  // 48U Arista 3-level slots 7-18
  m.TYPE_48U_ARISTA_E1     = rt("48U \u2014 Arista Ethernet1/X/Y (1774)",48,arista3(7,"E1/?/?"));
  // 48U Cisco 2-level slots 15-26
  m.TYPE_48U_CISCO_E2      = rt("48U \u2014 Cisco EthernetXX/Y (1710)",48,ethSlot4(15,"Ethernet","Eth?/??"));
  // 44U Cisco 2-level slots 16-26
  m.TYPE_44U_CISCO_E2      = rt("44U \u2014 Cisco EthernetXX/Y (1941)",44,ethSlot4(16,"Ethernet","Eth?/??"));
  // 32U Cisco 2-level slots 12-19
  m.TYPE_32U_CISCO_E2      = rt("32U \u2014 Cisco EthernetXX/Y (1819)",32,ethSlot4(12,"Ethernet","Eth?/??"));
  // 48U Mellanox dense slots 3-14
  m.TYPE_48U_MELLANOX_S2   = rt("48U \u2014 Mellanox X/Y (1588)",48,mellanoxDense(3,"?/??"));
  // 48U Mellanox sparse slots 1-24, subports /1 et /3
  m.TYPE_48U_MELLANOX_SPARSE = rt("48U \u2014 Mellanox sparse X/Y (1713)",48,ethSlot2odd(1,"","?/??"));
  // 48U flat 1-48
  m.TYPE_48U_FLAT           = rt("48U \u2014 Flat 1-48 (1767)",48,flat("??"));
  // Legacy sample types
  m.TYPE_A_48 = {label:"Type A (48U)",capacityU:48,mapPortByU:function(u){return"A-P"+String(u).padStart(2,"0");}};
  m.TYPE_B_96 = {label:"Type B (96U)",capacityU:96,halfUSlots:true,mapPortByU:function(u){return"B-SLOT-"+String(97-u).padStart(2,"0");}};

  // ══════ G4 zone types ══════

  // 96U Arista halfU (1723)
  m.TYPE_96U_ARISTA_1723   = rt("96U \u2014 Arista Ethernet1/X/Y 0.5U (1723)",96,arista3(7,"E1/?/?"),true);
  // 48U Arista (1773)
  m.TYPE_48U_ARISTA_1773   = rt("48U \u2014 Arista Ethernet1/X/Y (1773)",48,arista3(7,"E1/?/?"));

  // 48U Cisco EthernetXX/Y slots 15-26 (various rack_type IDs)
  var ciscoIds=[13,1816,1817,1952,1772];
  for(var i=0;i<ciscoIds.length;i++){
    var id=ciscoIds[i];
    m["TYPE_48U_CISCO_"+id]=rt("48U \u2014 Cisco EthernetXX/Y ("+id+")",48,ethSlot4(15,"Ethernet","Eth?/??"));
  }

  // 12U Cisco slots 12-19 4U servers (56)
  m.TYPE_12U_CISCO_56      = rt("12U \u2014 Cisco EthernetXX/Y 4U (56)",12,ethSlot4(12,"Ethernet","Eth?/??"));
  // 24U Cisco slots 15-20 2U servers (211, 1769)
  m.TYPE_24U_CISCO_211     = rt("24U \u2014 Cisco EthernetXX/Y 2U (211)",24,ethSlot4(15,"Ethernet","Eth?/??"));
  m.TYPE_24U_CISCO_1769    = rt("24U \u2014 Cisco EthernetXX/Y 2U (1769)",24,ethSlot4(15,"Ethernet","Eth?/??"));

  // 48U Ethernet odd slots 3-26 (1949)
  m.TYPE_48U_ETH_1949      = rt("48U \u2014 Ethernet slots 3-26 odd (1949)",48,ethSlot2odd(3,"Ethernet","Eth?/??"));

  // 48U slash2 15-26 no Ethernet prefix (144)
  m.TYPE_48U_SLASH2_144    = rt("48U \u2014 slash2 15-26 (144)",48,ethSlot4(15,"","?/??"));
  // 48U slash2 3-26 odd no prefix (1550)
  m.TYPE_48U_SLASH2_1550   = rt("48U \u2014 slash2 3-26 odd (1550)",48,ethSlot2odd(3,"","?/??"));
  // 24U slash2 3-14 odd (6)
  m.TYPE_24U_SLASH2_6      = rt("24U \u2014 slash2 odd (6)",24,ethSlot2odd(3,"","?/??"));
  // 24U slash2 3-14 2U servers (174)
  m.TYPE_24U_SLASH2_174    = rt("24U \u2014 slash2 2U servers (174)",24,ethSlot2odd(3,"","?/??"));

  // ══════ G1/G2/G3 auto-generated types ══════

  // chassis_sw1n / flat_48 → port = u (simple number)
  var flatIds=[101,103,108,125,131,147,158,162,166,177,182,191,
    214,220,225,231,242,244,265,279,283,294,
    15,16,21,25,26,39,46,47,5,52,53,60,75,8,80,91,97,
    1350,151,167,171,187,1963,22,221,243,252,266,267,269,282,34,61,98];
  for(var i=0;i<flatIds.length;i++){
    var id=flatIds[i];
    m["TYPE_48U_"+id]=rt("48U - flat ("+id+")",48,flat("??"));
  }

  // slash2_flat_48 → port = "1/u"
  var sl2Ids=[105,112,114,119,123,1312,1317,136,1385,141,1507,1549,
    1585,1590,149,150,160,163,165,192,200,202,210,215,229,247,249,
    251,254,27,287,295,36,85,93,94];
  for(var i=0;i<sl2Ids.length;i++){
    var id=sl2Ids[i];
    m["TYPE_48U_"+id]=rt("48U - sl2_flat ("+id+")",48,slash2flat("??"));
  }

  // eth_slash2_3to26_48ports_odd → Ethernet(3+floor((u-1)/2))/(1+2*((u-1)%2))
  var ethOddIds=[1315,1419,1672];
  for(var i=0;i<ethOddIds.length;i++){
    var id=ethOddIds[i];
    m["TYPE_48U_"+id]=rt("48U - eth_3to26_odd ("+id+")",48,ethSlot2odd(3,"Ethernet","??"));
  }

  // eth_slash2_15to26_48ports → Ethernet(15+floor((u-1)/4))/((u-1)%4+1)
  var eth15Ids=[1430,305];
  for(var i=0;i<eth15Ids.length;i++){
    var id=eth15Ids[i];
    m["TYPE_48U_"+id]=rt("48U - eth_15to26 ("+id+")",48,ethSlot4(15,"Ethernet","??"));
  }

  return m;
})();
