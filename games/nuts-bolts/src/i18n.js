// UI text. Language comes from DareHop's settings, else the browser (first 2 letters), else English.
const T = {
  en: {
    back: "Back",
    hT1: "Two challenges", hT2: "Stars", hT3: "Boosters", hT4: "Stuck?", hTime: "Time Challenge: clear the board before the timer runs out.", hMove: "Move Challenge: clear the board within the move limit. Each screw you move is 1 move; boosters are free.", hStarsTime: "Time: ★★★ with half the time left, ★★ with a fifth left.", hStarsMove: "Move: ★★★ with 20% of the moves left, ★★ with 5% left.", hStarsBooster: "Each booster you use costs 1 ★ (you always keep 1).", hOutTime: "Out of time? +1 min for 75 💎.", hOutMoves: "Out of moves? +5 moves for 75 💎.", hGlow: "A softly glowing plank is resting on screws: move one of those screws.", hNoWay: "“No way out!” means no move can clear the board any more: use a booster (close with X) or restart.",
    timeChallenge: "Time Challenge", moveChallenge: "Move Challenge", introTime: "Clear the board in {x}.", introMove: "Clear the board in {x} moves.", star3Time: "with {x} left", star3Move: "in {x} moves or fewer", outOfMoves: "Out of Moves!", addMoves: "Add 5 moves", left: "left",
    moves: "Moves", par: "par", noWayOut: "No way out!", noWayOutText: "There's no way to clear the board from here.", noWayHint: "No way out: use a booster or restart.", free: "FREE", undo: "Undo",
    winBoosters: 'Boosters used: −{n} ★', starLost: 'Booster used: −1 ★',
    buy: "Buy", buyOne: "Buy 1", bUndo: "Undo", bUnscrew: "Unscrew", bHammer: "Hammer", bHole: "+1 Hole", descHole: "Adds a new hole to the board.", tapSpotHole: "Tap a glowing spot to add a hole",
    'credits': "Credits", 'noMovesBooster': "No moves left! Try a booster.", 'pm.openDareHop': "Open the game on DareHop to buy diamonds", 'pm.signIn': "Sign in to DareHop to buy diamonds", 'pm.reload': "Reload the game to use your DareHop Coins", 'pm.notForGame': "Diamonds cannot be bought for this game yet", 'pm.unavailable': "Diamonds are not available right now", 'pm.noPacks': "No diamond packs on sale right now", 'pm.signedIn': "You signed in. Reload the game to load your progress and diamonds.", 'pm.signedOut': "You signed out. Reload the game.", 'pm.noCredits': "Not enough Credits", 'pm.walletLocked': "Your DareHop wallet is locked", 'pm.packGone': "That pack is no longer on sale", 'pm.buyFailed': "Could not buy diamonds right now", 'pm.bought': "+{n} diamonds",
    play: 'Play', levels: 'Levels', levelSelect: 'Level Select', howToPlay: 'How to Play', gotIt: 'Got It!',
    step1: 'Tap a screw.', step2: 'Tap an open hole.',
    htp2a: 'A plank needs 2 screws.', htp2b: 'With 1 it swings, with 0 it falls.',
    htp3a: 'Drop every plank', htp3b: 'before the timer runs out.',
    pause: 'Pause', resume: 'Resume', restart: 'Restart', home: 'Home', settings: 'Settings', sound: 'Sound', music: 'Music',
   
    descUndo: 'Takes back your last move.', descUnscrew: 'Remove a screw from the board.', descHammer: 'Breaks one plank.',
    cancel: 'Cancel', use: 'Use',
    outOfTime: 'Out of Time!', addTime: 'Add 1 minute', levelComplete: 'Level Complete', victory: 'Victory', next: 'Next',
    failed: 'Failed', notCompleted: 'Not completed', retry: 'Retry', diamonds: 'Diamonds', getDiamonds: 'Get Diamonds',
    noMoves: 'No moves left!', tapScrewRemove: 'Tap a screw to remove it', tapPlankSmash: 'Tap a plank to smash it',
    touchRemove: 'Touch to remove screws', touchPlace: 'Touch to place screws',
    moreLevels: 'More levels coming soon!', allDone: 'You cleared every level!', notEnough: 'Not enough diamonds',
    lv: 'Lv.', loading: 'Loading…',
  },
  es: {
    back: "Atrás",
    hT1: "Dos retos", hT2: "Estrellas", hT3: "Potenciadores", hT4: "¿Atascado?", hTime: "Reto de tiempo: vacía el tablero antes de que acabe el tiempo.", hMove: "Reto de movimientos: vacía el tablero sin pasarte del límite. Cada tornillo que mueves es 1 movimiento; los potenciadores no cuentan.", hStarsTime: "Tiempo: ★★★ con la mitad del tiempo, ★★ con una quinta parte.", hStarsMove: "Movimientos: ★★★ con el 20 % de los movimientos, ★★ con el 5 %.", hStarsBooster: "Cada potenciador usado cuesta 1 ★ (siempre te queda 1).", hOutTime: "¿Sin tiempo? +1 min por 75 💎.", hOutMoves: "¿Sin movimientos? +5 movimientos por 75 💎.", hGlow: "Una tabla que brilla está apoyada en tornillos: mueve uno de esos tornillos.", hNoWay: "«¡Sin salida!» significa que ningún movimiento puede vaciar el tablero: usa un potenciador (cierra con X) o reinicia.",
    timeChallenge: "Reto de tiempo", moveChallenge: "Reto de movimientos", introTime: "Vacía el tablero en {x}.", introMove: "Vacía el tablero en {x} movimientos.", star3Time: "con {x} restantes", star3Move: "en {x} movimientos o menos", outOfMoves: "¡Sin movimientos!", addMoves: "Añadir 5 movimientos", left: "restante",
    moves: "Movimientos", par: "par", noWayOut: "¡Sin salida!", noWayOutText: "Desde aquí no se puede vaciar el tablero.", noWayHint: "Sin salida: usa un potenciador o reinicia.", free: "GRATIS", undo: "Deshacer",
    winBoosters: 'Potenciadores: −{n} ★', starLost: 'Potenciador usado: −1 ★',
    buy: "Comprar", buyOne: "Comprar 1", bUndo: "Deshacer", bUnscrew: "Desatornillar", bHammer: "Martillo", bHole: "+1 Agujero", descHole: "Añade un agujero nuevo al tablero.", tapSpotHole: "Toca un punto brillante para añadir un agujero",
    'credits': "Créditos", 'noMovesBooster': "¡No quedan movimientos! Prueba un potenciador.", 'pm.openDareHop': "Abre el juego en DareHop para comprar diamantes", 'pm.signIn': "Inicia sesión en DareHop para comprar diamantes", 'pm.reload': "Recarga el juego para usar tus Coins de DareHop", 'pm.notForGame': "Aún no se pueden comprar diamantes en este juego", 'pm.unavailable': "Los diamantes no están disponibles ahora", 'pm.noPacks': "No hay packs de diamantes a la venta ahora", 'pm.signedIn': "Has iniciado sesión. Recarga el juego para cargar tu progreso y tus diamantes.", 'pm.signedOut': "Has cerrado sesión. Recarga el juego.", 'pm.noCredits': "No tienes suficientes Créditos", 'pm.walletLocked': "Tu cartera de DareHop está bloqueada", 'pm.packGone': "Ese pack ya no está a la venta", 'pm.buyFailed': "No se pudieron comprar diamantes ahora", 'pm.bought': "+{n} diamantes",
    play: 'Jugar', levels: 'Niveles', levelSelect: 'Niveles', howToPlay: 'Cómo jugar', gotIt: '¡Entendido!',
    step1: 'Toca un tornillo.', step2: 'Toca un agujero libre.',
    htp2a: 'Una tabla necesita 2 tornillos.', htp2b: 'Con 1 se balancea, con 0 cae.',
    htp3a: 'Haz caer todas las tablas', htp3b: 'antes de que acabe el tiempo.',
    pause: 'Pausa', resume: 'Seguir', restart: 'Reiniciar', home: 'Inicio', settings: 'Ajustes', sound: 'Sonido', music: 'Música',
   
    descUndo: 'Deshace tu último movimiento.', descUnscrew: 'Quita un tornillo del tablero.', descHammer: 'Rompe una tabla.',
    cancel: 'Cancelar', use: 'Usar',
    outOfTime: '¡Sin tiempo!', addTime: 'Añadir 1 minuto', levelComplete: 'Nivel completado', victory: 'Victoria', next: 'Siguiente',
    failed: 'Fallido', notCompleted: 'No completado', retry: 'Reintentar', diamonds: 'Diamantes', getDiamonds: 'Conseguir diamantes',
    noMoves: '¡No quedan movimientos!', tapScrewRemove: 'Toca un tornillo para quitarlo', tapPlankSmash: 'Toca una tabla para romperla',
    touchRemove: 'Toca para quitar tornillos', touchPlace: 'Toca para colocar tornillos',
    moreLevels: '¡Pronto habrá más niveles!', allDone: '¡Has superado todos los niveles!', notEnough: 'No tienes suficientes diamantes',
    lv: 'Niv.', loading: 'Cargando…',
  },
  fr: {
    back: "Retour",
    hT1: "Deux défis", hT2: "Étoiles", hT3: "Bonus", hT4: "Bloqué ?", hTime: "Défi chrono : vide le plateau avant la fin du temps.", hMove: "Défi coups : vide le plateau sans dépasser la limite. Chaque vis déplacée compte 1 coup ; les bonus sont gratuits.", hStarsTime: "Chrono : ★★★ avec la moitié du temps, ★★ avec un cinquième.", hStarsMove: "Coups : ★★★ avec 20 % des coups restants, ★★ avec 5 %.", hStarsBooster: "Chaque bonus utilisé coûte 1 ★ (il en reste toujours 1).", hOutTime: "Plus de temps ? +1 min pour 75 💎.", hOutMoves: "Plus de coups ? +5 coups pour 75 💎.", hGlow: "Une planche qui brille repose sur des vis : déplace l’une de ces vis.", hNoWay: "« Aucune issue ! » signifie qu’aucun coup ne peut vider le plateau : utilise un bonus (ferme avec X) ou recommence.",
    timeChallenge: "Défi chrono", moveChallenge: "Défi coups", introTime: "Vide le plateau en {x}.", introMove: "Vide le plateau en {x} coups.", star3Time: "avec {x} restantes", star3Move: "en {x} coups ou moins", outOfMoves: "Plus de coups !", addMoves: "Ajouter 5 coups", left: "restant",
    moves: "Coups", par: "par", noWayOut: "Aucune issue !", noWayOutText: "Impossible de vider le plateau à partir d’ici.", noWayHint: "Aucune issue : utilise un bonus ou recommence.", free: "GRATUIT", undo: "Annuler",
    winBoosters: 'Bonus utilisés : −{n} ★', starLost: 'Bonus utilisé : −1 ★',
    buy: "Acheter", buyOne: "Acheter 1", bUndo: "Annuler", bUnscrew: "Dévisser", bHammer: "Marteau", bHole: "+1 Trou", descHole: "Ajoute un nouveau trou au plateau.", tapSpotHole: "Touche un point lumineux pour ajouter un trou",
    'credits': "Crédits", 'noMovesBooster': "Plus aucun coup ! Essaie un bonus.", 'pm.openDareHop': "Ouvre le jeu sur DareHop pour acheter des diamants", 'pm.signIn': "Connecte-toi à DareHop pour acheter des diamants", 'pm.reload': "Recharge le jeu pour utiliser tes Coins DareHop", 'pm.notForGame': "Les diamants ne sont pas encore en vente pour ce jeu", 'pm.unavailable': "Les diamants ne sont pas disponibles pour le moment", 'pm.noPacks': "Aucun pack de diamants en vente pour le moment", 'pm.signedIn': "Tu es connecté. Recharge le jeu pour charger ta progression et tes diamants.", 'pm.signedOut': "Tu es déconnecté. Recharge le jeu.", 'pm.noCredits': "Pas assez de Crédits", 'pm.walletLocked': "Ton portefeuille DareHop est verrouillé", 'pm.packGone': "Ce pack n’est plus en vente", 'pm.buyFailed': "Impossible d’acheter des diamants pour le moment", 'pm.bought': "+{n} diamants",
    play: 'Jouer', levels: 'Niveaux', levelSelect: 'Niveaux', howToPlay: 'Comment jouer', gotIt: 'Compris !',
    step1: 'Touche une vis.', step2: 'Touche un trou libre.',
    htp2a: 'Une planche a besoin de 2 vis.', htp2b: 'Avec 1 elle pivote, sans vis elle tombe.',
    htp3a: 'Fais tomber toutes les planches', htp3b: 'avant la fin du temps.',
    pause: 'Pause', resume: 'Reprendre', restart: 'Recommencer', home: 'Accueil', settings: 'Réglages', sound: 'Son', music: 'Musique',
   
    descUndo: 'Annule ton dernier coup.', descUnscrew: 'Retire une vis du plateau.', descHammer: 'Casse une planche.',
    cancel: 'Annuler', use: 'Utiliser',
    outOfTime: 'Temps écoulé !', addTime: 'Ajouter 1 minute', levelComplete: 'Niveau terminé', victory: 'Victoire', next: 'Suivant',
    failed: 'Échec', notCompleted: 'Non terminé', retry: 'Réessayer', diamonds: 'Diamants', getDiamonds: 'Obtenir des diamants',
    noMoves: 'Plus aucun coup !', tapScrewRemove: 'Touche une vis pour la retirer', tapPlankSmash: 'Touche une planche pour la casser',
    touchRemove: 'Touche pour retirer les vis', touchPlace: 'Touche pour placer les vis',
    moreLevels: 'D’autres niveaux arrivent bientôt !', allDone: 'Tu as fini tous les niveaux !', notEnough: 'Pas assez de diamants',
    lv: 'Niv.', loading: 'Chargement…',
  },
  de: {
    back: "Zurück",
    hT1: "Zwei Herausforderungen", hT2: "Sterne", hT3: "Booster", hT4: "Feststecken?", hTime: "Zeit-Challenge: leere das Brett, bevor die Zeit abläuft.", hMove: "Zug-Challenge: leere das Brett innerhalb des Zuglimits. Jede bewegte Schraube ist 1 Zug; Booster sind gratis.", hStarsTime: "Zeit: ★★★ mit der Hälfte der Zeit übrig, ★★ mit einem Fünftel.", hStarsMove: "Züge: ★★★ mit 20 % der Züge übrig, ★★ mit 5 %.", hStarsBooster: "Jeder benutzte Booster kostet 1 ★ (1 bleibt immer).", hOutTime: "Zeit um? +1 Min. für 75 💎.", hOutMoves: "Keine Züge mehr? +5 Züge für 75 💎.", hGlow: "Ein leicht leuchtendes Brett liegt auf Schrauben: bewege eine dieser Schrauben.", hNoWay: "„Kein Ausweg!“ heißt: Kein Zug kann das Brett mehr leeren. Nutze ein Extra (mit X schließen) oder starte neu.",
    timeChallenge: "Zeit-Challenge", moveChallenge: "Zug-Challenge", introTime: "Leere das Brett in {x}.", introMove: "Leere das Brett in {x} Zügen.", star3Time: "mit {x} übrig", star3Move: "in höchstens {x} Zügen", outOfMoves: "Keine Züge mehr!", addMoves: "5 Züge dazu", left: "übrig",
    moves: "Züge", par: "Par", noWayOut: "Kein Ausweg!", noWayOutText: "Von hier aus lässt sich das Brett nicht mehr leeren.", noWayHint: "Kein Ausweg: nutze ein Extra oder starte neu.", free: "GRATIS", undo: "Zurück",
    winBoosters: 'Booster benutzt: −{n} ★', starLost: 'Booster benutzt: −1 ★',
    buy: "Kaufen", buyOne: "1 kaufen:", bUndo: "Rückgängig", bUnscrew: "Abschrauben", bHammer: "Hammer", bHole: "+1 Loch", descHole: "Fügt dem Brett ein neues Loch hinzu.", tapSpotHole: "Tippe auf einen leuchtenden Punkt für ein neues Loch",
    'credits': "Credits", 'noMovesBooster': "Keine Züge mehr! Probier einen Booster.", 'pm.openDareHop': "Öffne das Spiel auf DareHop, um Diamanten zu kaufen", 'pm.signIn': "Melde dich bei DareHop an, um Diamanten zu kaufen", 'pm.reload': "Lade das Spiel neu, um deine DareHop-Coins zu nutzen", 'pm.notForGame': "Für dieses Spiel gibt es noch keine Diamanten zu kaufen", 'pm.unavailable': "Diamanten sind gerade nicht verfügbar", 'pm.noPacks': "Gerade keine Diamantenpakete im Angebot", 'pm.signedIn': "Du bist angemeldet. Lade das Spiel neu, um Fortschritt und Diamanten zu laden.", 'pm.signedOut': "Du bist abgemeldet. Lade das Spiel neu.", 'pm.noCredits': "Nicht genug Credits", 'pm.walletLocked': "Deine DareHop-Wallet ist gesperrt", 'pm.packGone': "Dieses Paket gibt es nicht mehr", 'pm.buyFailed': "Diamanten können gerade nicht gekauft werden", 'pm.bought': "+{n} Diamanten",
    play: 'Spielen', levels: 'Level', levelSelect: 'Levelauswahl', howToPlay: 'Spielanleitung', gotIt: 'Alles klar!',
    step1: 'Tippe auf eine Schraube.', step2: 'Tippe auf ein freies Loch.',
    htp2a: 'Ein Brett braucht 2 Schrauben.', htp2b: 'Mit 1 schwingt es, ohne fällt es.',
    htp3a: 'Lass alle Bretter fallen,', htp3b: 'bevor die Zeit abläuft.',
    pause: 'Pause', resume: 'Weiter', restart: 'Neustart', home: 'Start', settings: 'Einstellungen', sound: 'Ton', music: 'Musik',
   
    descUndo: 'Nimmt deinen letzten Zug zurück.', descUnscrew: 'Entfernt eine Schraube.', descHammer: 'Zerschlägt ein Brett.',
    cancel: 'Abbrechen', use: 'Nutzen',
    outOfTime: 'Zeit abgelaufen!', addTime: '1 Minute dazu', levelComplete: 'Level geschafft', victory: 'Sieg', next: 'Weiter',
    failed: 'Verloren', notCompleted: 'Nicht geschafft', retry: 'Nochmal', diamonds: 'Diamanten', getDiamonds: 'Diamanten holen',
    noMoves: 'Keine Züge mehr!', tapScrewRemove: 'Tippe auf eine Schraube, um sie zu entfernen', tapPlankSmash: 'Tippe auf ein Brett, um es zu zerschlagen',
    touchRemove: 'Tippen zum Herausdrehen', touchPlace: 'Tippen zum Einsetzen',
    moreLevels: 'Bald gibt es neue Level!', allDone: 'Du hast alle Level geschafft!', notEnough: 'Nicht genug Diamanten',
    lv: 'Lv.', loading: 'Lädt…',
  },
  pt: {
    back: "Voltar",
    hT1: "Dois desafios", hT2: "Estrelas", hT3: "Reforços", hT4: "Travou?", hTime: "Desafio de tempo: limpe o tabuleiro antes de o tempo acabar.", hMove: "Desafio de jogadas: limpe o tabuleiro dentro do limite. Cada parafuso movido é 1 jogada; reforços não contam.", hStarsTime: "Tempo: ★★★ com metade do tempo, ★★ com um quinto.", hStarsMove: "Jogadas: ★★★ com 20% das jogadas, ★★ com 5%.", hStarsBooster: "Cada reforço usado custa 1 ★ (você sempre fica com 1).", hOutTime: "Sem tempo? +1 min por 75 💎.", hOutMoves: "Sem jogadas? +5 jogadas por 75 💎.", hGlow: "Uma tábua brilhando está apoiada em parafusos: mova um desses parafusos.", hNoWay: "“Sem saída!” quer dizer que nenhuma jogada limpa mais o tabuleiro: use um reforço (feche com X) ou recomece.",
    timeChallenge: "Desafio de tempo", moveChallenge: "Desafio de jogadas", introTime: "Limpe o tabuleiro em {x}.", introMove: "Limpe o tabuleiro em {x} jogadas.", star3Time: "com {x} restantes", star3Move: "em {x} jogadas ou menos", outOfMoves: "Sem jogadas!", addMoves: "Mais 5 jogadas", left: "restante",
    moves: "Jogadas", par: "par", noWayOut: "Sem saída!", noWayOutText: "Daqui não há como limpar o tabuleiro.", noWayHint: "Sem saída: use um reforço ou reinicie.", free: "GRÁTIS", undo: "Desfazer",
    winBoosters: 'Reforços usados: −{n} ★', starLost: 'Reforço usado: −1 ★',
    buy: "Comprar", buyOne: "Comprar 1", bUndo: "Desfazer", bUnscrew: "Desparafusar", bHammer: "Martelo", bHole: "+1 Furo", descHole: "Adiciona um furo novo ao tabuleiro.", tapSpotHole: "Toque num ponto brilhante para adicionar um furo",
    'credits': "Créditos", 'noMovesBooster': "Sem jogadas! Tente um bônus.", 'pm.openDareHop': "Abra o jogo no DareHop para comprar diamantes", 'pm.signIn': "Entre no DareHop para comprar diamantes", 'pm.reload': "Recarregue o jogo para usar suas Coins do DareHop", 'pm.notForGame': "Ainda não é possível comprar diamantes neste jogo", 'pm.unavailable': "Diamantes indisponíveis no momento", 'pm.noPacks': "Nenhum pacote de diamantes à venda agora", 'pm.signedIn': "Você entrou. Recarregue o jogo para carregar seu progresso e diamantes.", 'pm.signedOut': "Você saiu. Recarregue o jogo.", 'pm.noCredits': "Créditos insuficientes", 'pm.walletLocked': "Sua carteira DareHop está bloqueada", 'pm.packGone': "Esse pacote não está mais à venda", 'pm.buyFailed': "Não foi possível comprar diamantes agora", 'pm.bought': "+{n} diamantes",
    play: 'Jogar', levels: 'Níveis', levelSelect: 'Níveis', howToPlay: 'Como jogar', gotIt: 'Entendi!',
    step1: 'Toque num parafuso.', step2: 'Toque num furo livre.',
    htp2a: 'Uma tábua precisa de 2 parafusos.', htp2b: 'Com 1 ela balança, com 0 cai.',
    htp3a: 'Derrube todas as tábuas', htp3b: 'antes que o tempo acabe.',
    pause: 'Pausa', resume: 'Continuar', restart: 'Reiniciar', home: 'Início', settings: 'Ajustes', sound: 'Som', music: 'Música',
   
    descUndo: 'Desfaz sua última jogada.', descUnscrew: 'Remove um parafuso do tabuleiro.', descHammer: 'Quebra uma tábua.',
    cancel: 'Cancelar', use: 'Usar',
    outOfTime: 'Acabou o tempo!', addTime: 'Mais 1 minuto', levelComplete: 'Nível concluído', victory: 'Vitória', next: 'Próximo',
    failed: 'Falhou', notCompleted: 'Não concluído', retry: 'Tentar de novo', diamonds: 'Diamantes', getDiamonds: 'Obter diamantes',
    noMoves: 'Sem jogadas!', tapScrewRemove: 'Toque num parafuso para removê-lo', tapPlankSmash: 'Toque numa tábua para quebrá-la',
    touchRemove: 'Toque para tirar parafusos', touchPlace: 'Toque para colocar parafusos',
    moreLevels: 'Mais níveis em breve!', allDone: 'Você concluiu todos os níveis!', notEnough: 'Diamantes insuficientes',
    lv: 'Nv.', loading: 'Carregando…',
  },
  tr: {
    back: "Geri",
    hT1: "İki görev", hT2: "Yıldızlar", hT3: "Güçlendiriciler", hT4: "Takıldın mı?", hTime: "Zaman görevi: süre bitmeden tahtayı temizle.", hMove: "Hamle görevi: tahtayı hamle sınırı içinde temizle. Taşıdığın her vida 1 hamledir; güçlendiriciler sayılmaz.", hStarsTime: "Zaman: sürenin yarısı kalırsa ★★★, beşte biri kalırsa ★★.", hStarsMove: "Hamle: hamlelerin %20’si kalırsa ★★★, %5’i kalırsa ★★.", hStarsBooster: "Kullandığın her güçlendirici 1 ★ götürür (1 ★ her zaman kalır).", hOutTime: "Süre mi bitti? 75 💎 ile +1 dk.", hOutMoves: "Hamle mi bitti? 75 💎 ile +5 hamle.", hGlow: "Hafifçe parlayan tahta vidaların üzerinde duruyor: o vidalardan birini taşı.", hNoWay: "“Çıkış yok!” artık hiçbir hamlenin tahtayı temizleyemeyeceği demek: bir güçlendirici kullan (X ile kapat) ya da yeniden başla.",
    timeChallenge: "Zaman Görevi", moveChallenge: "Hamle Görevi", introTime: "Tahtayı {x} içinde temizle.", introMove: "Tahtayı {x} hamlede temizle.", star3Time: "{x} kala", star3Move: "{x} hamle veya daha az", outOfMoves: "Hamle kalmadı!", addMoves: "5 hamle ekle", left: "kaldı",
    moves: "Hamle", par: "par", noWayOut: "Çıkış yok!", noWayOutText: "Buradan tahtayı temizlemenin bir yolu yok.", noWayHint: "Çıkış yok: bir güçlendirici kullan ya da yeniden başla.", free: "ÜCRETSİZ", undo: "Geri al",
    winBoosters: 'Güçlendirici: −{n} ★', starLost: 'Güçlendirici kullanıldı: −1 ★',
    buy: "Satın al", buyOne: "1 adet al:", bUndo: "Geri Al", bUnscrew: "Vida Sök", bHammer: "Çekiç", bHole: "+1 Delik", descHole: "Tahtaya yeni bir delik ekler.", tapSpotHole: "Delik eklemek için parlayan bir noktaya dokun",
    'credits': "Kredi", 'noMovesBooster': "Hamle kalmadı! Bir güçlendirici dene.", 'pm.openDareHop': "Elmas almak için oyunu DareHop’ta aç", 'pm.signIn': "Elmas almak için DareHop’a giriş yap", 'pm.reload': "DareHop Coin’lerini kullanmak için oyunu yeniden yükle", 'pm.notForGame': "Bu oyun için henüz elmas satın alınamıyor", 'pm.unavailable': "Elmaslar şu anda kullanılamıyor", 'pm.noPacks': "Şu anda satışta elmas paketi yok", 'pm.signedIn': "Giriş yaptın. İlerlemeni ve elmaslarını yüklemek için oyunu yeniden yükle.", 'pm.signedOut': "Çıkış yaptın. Oyunu yeniden yükle.", 'pm.noCredits': "Yeterli Kredi yok", 'pm.walletLocked': "DareHop cüzdanın kilitli", 'pm.packGone': "Bu paket artık satışta değil", 'pm.buyFailed': "Şu anda elmas alınamıyor", 'pm.bought': "+{n} elmas",
    play: 'Oyna', levels: 'Bölümler', levelSelect: 'Bölüm Seç', howToPlay: 'Nasıl Oynanır', gotIt: 'Anladım!',
    step1: 'Bir vidaya dokun.', step2: 'Boş bir deliğe dokun.',
    htp2a: 'Bir tahtaya 2 vida gerekir.', htp2b: '1 vidayla sallanır, vidasız düşer.',
    htp3a: 'Süre bitmeden', htp3b: 'tüm tahtaları düşür.',
    pause: 'Duraklat', resume: 'Devam', restart: 'Yeniden', home: 'Ana Sayfa', settings: 'Ayarlar', sound: 'Ses', music: 'Müzik',
   
    descUndo: 'Son hamleni geri alır.', descUnscrew: 'Tahtadan bir vida söker.', descHammer: 'Bir tahtayı kırar.',
    cancel: 'İptal', use: 'Kullan',
    outOfTime: 'Süre doldu!', addTime: '1 dakika ekle', levelComplete: 'Bölüm Tamam', victory: 'Zafer', next: 'Sonraki',
    failed: 'Başarısız', notCompleted: 'Tamamlanmadı', retry: 'Tekrar', diamonds: 'Elmaslar', getDiamonds: 'Elmas al',
    noMoves: 'Hamle kalmadı!', tapScrewRemove: 'Sökmek için bir vidaya dokun', tapPlankSmash: 'Kırmak için bir tahtaya dokun',
    touchRemove: 'Vidaları sökmek için dokun', touchPlace: 'Vidaları takmak için dokun',
    moreLevels: 'Yeni bölümler yakında!', allDone: 'Tüm bölümleri bitirdin!', notEnough: 'Yeterli elmas yok',
    lv: 'Bl.', loading: 'Yükleniyor…',
  },
  ru: {
    back: "Назад",
    hT1: "Два испытания", hT2: "Звёзды", hT3: "Бустеры", hT4: "Застрял?", hTime: "Испытание на время: очисти доску, пока не кончилось время.", hMove: "Испытание на ходы: очисти доску в пределах лимита ходов. Каждый перенос винта — 1 ход; бустеры бесплатны.", hStarsTime: "Время: ★★★ если осталась половина времени, ★★ если пятая часть.", hStarsMove: "Ходы: ★★★ если осталось 20% ходов, ★★ если 5%.", hStarsBooster: "Каждый бустер стоит 1 ★ (одна звезда остаётся всегда).", hOutTime: "Время вышло? +1 мин за 75 💎.", hOutMoves: "Ходы кончились? +5 ходов за 75 💎.", hGlow: "Светящаяся доска лежит на винтах: перенеси один из этих винтов.", hNoWay: "«Выхода нет!» значит, что ни один ход уже не очистит доску: используй бонус (закрой крестиком) или начни заново.",
    timeChallenge: "Испытание на время", moveChallenge: "Испытание на ходы", introTime: "Очисти доску за {x}.", introMove: "Очисти доску за {x} ходов.", star3Time: "осталось {x}", star3Move: "за {x} ходов или меньше", outOfMoves: "Ходы кончились!", addMoves: "Добавить 5 ходов", left: "осталось",
    moves: "Ходы", par: "пар", noWayOut: "Выхода нет!", noWayOutText: "Отсюда доску уже не очистить.", noWayHint: "Выхода нет: используй бонус или начни заново.", free: "БЕСПЛАТНО", undo: "Отменить",
    winBoosters: 'Бустеры: −{n} ★', starLost: 'Бустер использован: −1 ★',
    buy: "Купить", buyOne: "Купить 1:", bUndo: "Отмена", bUnscrew: "Выкрутить", bHammer: "Молоток", bHole: "+1 Отверстие", descHole: "Добавляет новое отверстие на доску.", tapSpotHole: "Нажми на светящуюся точку, чтобы добавить отверстие",
    'credits': "кредитов", 'noMovesBooster': "Ходов больше нет! Попробуй бонус.", 'pm.openDareHop': "Открой игру на DareHop, чтобы купить алмазы", 'pm.signIn': "Войди в DareHop, чтобы купить алмазы", 'pm.reload': "Перезагрузи игру, чтобы использовать Coins DareHop", 'pm.notForGame': "Алмазы для этой игры пока не продаются", 'pm.unavailable': "Алмазы сейчас недоступны", 'pm.noPacks': "Сейчас нет наборов алмазов в продаже", 'pm.signedIn': "Ты вошёл. Перезагрузи игру, чтобы загрузить прогресс и алмазы.", 'pm.signedOut': "Ты вышел. Перезагрузи игру.", 'pm.noCredits': "Не хватает кредитов", 'pm.walletLocked': "Твой кошелёк DareHop заблокирован", 'pm.packGone': "Этот набор больше не продаётся", 'pm.buyFailed': "Сейчас не получается купить алмазы", 'pm.bought': "+{n} алмазов",
    play: 'Играть', levels: 'Уровни', levelSelect: 'Уровни', howToPlay: 'Как играть', gotIt: 'Понятно!',
    step1: 'Нажми на винт.', step2: 'Нажми на свободное отверстие.',
    htp2a: 'Доске нужно 2 винта.', htp2b: 'С одним она качается, без винтов падает.',
    htp3a: 'Урони все доски,', htp3b: 'пока не кончилось время.',
    pause: 'Пауза', resume: 'Продолжить', restart: 'Заново', home: 'Меню', settings: 'Настройки', sound: 'Звук', music: 'Музыка',
   
    descUndo: 'Отменяет последний ход.', descUnscrew: 'Убирает винт с доски.', descHammer: 'Разбивает одну доску.',
    cancel: 'Отмена', use: 'Да',
    outOfTime: 'Время вышло!', addTime: 'Добавить 1 минуту', levelComplete: 'Уровень пройден', victory: 'Победа', next: 'Дальше',
    failed: 'Провал', notCompleted: 'Не пройдено', retry: 'Ещё раз', diamonds: 'Алмазы', getDiamonds: 'Получить алмазы',
    noMoves: 'Ходов больше нет!', tapScrewRemove: 'Нажми на винт, чтобы убрать его', tapPlankSmash: 'Нажми на доску, чтобы разбить её',
    touchRemove: 'Нажми, чтобы выкрутить', touchPlace: 'Нажми, чтобы вкрутить',
    moreLevels: 'Скоро будут новые уровни!', allDone: 'Ты прошёл все уровни!', notEnough: 'Не хватает алмазов',
    lv: 'Ур.', loading: 'Загрузка…',
  },
};

let lang = 'en';
export function setLanguage(code) {
  const c = String(code || '').slice(0, 2).toLowerCase();
  lang = T[c] ? c : 'en';
  document.documentElement.lang = lang;
  return lang;
}
export const t = k => (T[lang] && T[lang][k]) || T.en[k] || k;
// Player messages from platform.js: 'pm.key' or 'pm.key|N'. Anything else (a DareHop note) is shown as sent.
export function tm(msg) {
  if (typeof msg !== 'string' || !msg.startsWith('pm.')) return msg;
  const [k, n] = msg.split('|');
  return t(k).replace('{n}', n == null ? '' : Number(n).toLocaleString(lang));
}
export function applyI18n(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-pm]')) el.textContent = tm(el.dataset.pm);
}
