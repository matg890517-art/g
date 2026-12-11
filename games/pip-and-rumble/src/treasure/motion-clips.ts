export const CLIPS = {
  idle_loop:{label:"Breathing idle",seconds:2.4,loop:true,category:"Foundation",actors:"both"},
  idle_fidget_01:{label:"Idle glance • pose study",seconds:1.0,loop:false,category:"Foundation",actors:"both"},
  idle_fidget_02:{label:"Idle settle • pose study",seconds:1.0,loop:false,category:"Foundation",actors:"both"},
  move_start:{label:"First step",seconds:.13,loop:false,category:"Foundation",actors:"both"},
  walk_loop:{label:"Walk / low speed",seconds:1.0,loop:true,category:"Foundation",actors:"both"},
  run_loop:{label:"Run",seconds:.62,loop:true,category:"Foundation",actors:"both"},
  brake_stop:{label:"Brake and settle",seconds:.17,loop:false,category:"Foundation",actors:"both"},
  turn_180:{label:"Plant and turn",seconds:.13,loop:false,category:"Foundation",actors:"both"},
  jump_anticipate:{label:"Takeoff compression",seconds:.07,loop:false,category:"Jump",actors:"both"},
  jump_rise:{label:"Jump rise",seconds:.24,loop:false,category:"Jump",actors:"both"},
  jump_apex:{label:"Jump apex",seconds:.13,loop:false,category:"Jump",actors:"both"},
  jump_fall:{label:"Jump fall",seconds:.25,loop:false,category:"Jump",actors:"both"},
  land_soft:{label:"Soft landing",seconds:.13,loop:false,category:"Jump",actors:"both"},
  land_hard:{label:"Heavy landing",seconds:.22,loop:false,category:"Jump",actors:"both"},
  edge_balance:{label:"Ledge balance • pose study",seconds:1.8,loop:true,category:"Foundation",actors:"both"},
  exit_enter:{label:"Enter the exit",seconds:.22,loop:false,category:"Finish",actors:"both"},
  victory_loop:{label:"Shared victory",seconds:2.1,loop:false,category:"Finish",actors:"both"},
  milo_push_large:{label:"Brace and shove",seconds:1.1,loop:true,category:"Cooperation",actors:"milo"},
  toto_narrow_passage:{label:"Narrow passage",seconds:.85,loop:true,category:"Cooperation",actors:"toto"},
  partner_support:{label:"Stand and balance on Milo",seconds:1.8,loop:true,category:"Cooperation",actors:"both"},
} as const;

export type ClipId=keyof typeof CLIPS;
