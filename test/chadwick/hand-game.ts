/** The event file of a synthetic game called in the bottom of the fifth. */
export const eventFile = `id,TEST2023001
info,visteam,VIS
info,hometeam,HOM
info,usedh,false
start,v1,"Name, 1",0,1,1
start,v2,"Name, 2",0,2,2
start,v3,"Name, 3",0,3,3
start,v4,"Name, 4",0,4,4
start,v5,"Name, 5",0,5,5
start,v6,"Name, 6",0,6,6
start,v7,"Name, 7",0,7,7
start,v8,"Name, 8",0,8,8
start,v9,"Name, 9",0,9,9
start,h1,"Name, 1",1,1,1
start,h2,"Name, 2",1,2,2
start,h3,"Name, 3",1,3,3
start,h4,"Name, 4",1,4,4
start,h5,"Name, 5",1,5,5
start,h6,"Name, 6",1,6,6
start,h7,"Name, 7",1,7,7
start,h8,"Name, 8",1,8,8
start,h9,"Name, 9",1,9,9
play,1,0,v1,10,B,NP
sub,h10,"Replacement, Pitcher",1,1,1
play,1,0,v1,10,BX,S
play,1,0,v2,??,,8
play,1,0,v3,??,,8
play,1,0,v4,??,,8
play,1,1,h10,??,,HR
play,1,1,h2,??,,8
play,1,1,h3,??,,8
play,1,1,h4,??,,8
play,2,0,v5,??,,8
play,2,0,v6,??,,8
play,2,0,v7,??,,8
play,2,1,h5,??,,8
play,2,1,h6,??,,8
play,2,1,h7,??,,8
play,3,0,v8,??,,8
play,3,0,v9,??,,8
play,3,0,v1,??,,8
play,3,1,h8,??,,8
play,3,1,h9,??,,8
play,3,1,h10,??,,8
play,4,0,v2,??,,8
play,4,0,v3,??,,8
play,4,0,v4,??,,8
play,4,1,h2,??,,8
play,4,1,h3,??,,8
play,4,1,h4,??,,8
play,5,0,v5,??,,8
play,5,0,v6,??,,8
play,5,0,v7,??,,8
play,5,1,h5,??,,T
play,5,1,h6,??,,S`

const header = "GAME_ID,EVENT_ID,INN_CT,BAT_HOME_ID,OUTS_CT," +
  "AWAY_SCORE_CT,HOME_SCORE_CT,BASE1_RUN_ID,BASE2_RUN_ID,BASE3_RUN_ID," +
  "BAT_ID,PIT_ID,POS2_FLD_ID,COUNT_TX,PITCH_SEQ_TX,EVENT_CD,BAT_DEST_ID," +
  "RUN1_DEST_ID,RUN2_DEST_ID,RUN3_DEST_ID,EVENT_RUNS_CT,GAME_END_FL"

/** Independently stated Chadwick rows for the synthetic event file. */
export const csvFile = header + `
TEST2023001,1,1,0,0,0,0,,,,v1,h10,h2,10,BX,20,1,0,0,0,0,F
TEST2023001,2,1,0,0,0,0,v1,,,v2,h10,h2,??,,2,0,1,0,0,0,F
TEST2023001,3,1,0,1,0,0,v1,,,v3,h10,h2,??,,2,0,1,0,0,0,F
TEST2023001,4,1,0,2,0,0,v1,,,v4,h10,h2,??,,2,0,1,0,0,0,F
TEST2023001,5,1,1,0,0,0,,,,h10,v1,v2,??,,23,4,0,0,0,1,F
TEST2023001,6,1,1,0,0,1,,,,h2,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,7,1,1,1,0,1,,,,h3,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,8,1,1,2,0,1,,,,h4,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,9,2,0,0,0,1,,,,v5,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,10,2,0,1,0,1,,,,v6,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,11,2,0,2,0,1,,,,v7,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,12,2,1,0,0,1,,,,h5,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,13,2,1,1,0,1,,,,h6,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,14,2,1,2,0,1,,,,h7,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,15,3,0,0,0,1,,,,v8,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,16,3,0,1,0,1,,,,v9,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,17,3,0,2,0,1,,,,v1,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,18,3,1,0,0,1,,,,h8,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,19,3,1,1,0,1,,,,h9,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,20,3,1,2,0,1,,,,h10,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,21,4,0,0,0,1,,,,v2,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,22,4,0,1,0,1,,,,v3,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,23,4,0,2,0,1,,,,v4,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,24,4,1,0,0,1,,,,h2,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,25,4,1,1,0,1,,,,h3,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,26,4,1,2,0,1,,,,h4,v1,v2,??,,2,0,0,0,0,0,F
TEST2023001,27,5,0,0,0,1,,,,v5,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,28,5,0,1,0,1,,,,v6,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,29,5,0,2,0,1,,,,v7,h10,h2,??,,2,0,0,0,0,0,F
TEST2023001,30,5,1,0,0,1,,,,h5,v1,v2,??,,22,3,0,0,0,0,F
TEST2023001,31,5,1,0,0,1,,,h5,h6,v1,v2,??,,20,1,0,0,3,0,T`
