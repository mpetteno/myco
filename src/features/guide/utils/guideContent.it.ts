/*
 * The text of the Help screen in Italian. The compiler requires the same topics as
 * guideContent.en.ts. See docs/localization.md, "Fixed frontend messages".
 */

import type { englishGuide, GuideTopic } from './guideContent.en';

export const italianGuide = {
  intro: {
    description: 'Myco è uno strumento per progettare l’orto, pianificare le colture e tenere un diario dei lavori.',
    workflow: [
      'Crea o apri un orto. Controlla la disposizione in Stato attuale e i lavori nel Calendario.',
      'Usa Bozze per progettare prode, aree di coltivazione, pacciamatura e semine in semenzaio.',
      'Scegli Pianifica bozza per mettere i lavori in calendario e Registra esecuzione quando li completi.',
    ],
  },
  topics: {
    gardens: {
      title: 'Creare e gestire gli orti',
      summary:
        'Ogni orto raccoglie la disposizione delle prode, le bozze, il semenzaio e la cronologia dei lavori. Imposta la posizione per ottenere indicazioni regionali.',
      details: [
        'Scegli Crea un orto e inserisci nome, larghezza, lunghezza e regione. La città è facoltativa. Le misure seguono una griglia di 5 cm.',
        'In Stato attuale, seleziona il nome dell’orto per aprirne un altro o crearne uno nuovo. Usa Aggiorna gli orti per trovare gli orti appena condivisi con te e Ricarica questo orto per vedere le modifiche degli altri in quello aperto.',
        'Il proprietario apre Impostazioni dell’orto per rinominare l’orto, aggiornarne la posizione o condividerlo. Modifica le dimensioni in Dimensioni orto dalla bozza. Tutte le prode devono rimanere entro il nuovo perimetro.',
        'Il proprietario può scegliere Elimina orto nelle impostazioni. L’eliminazione è definitiva, vale per tutti quelli con cui l’orto è condiviso e comprende bozze, lavori, note e foto.',
        'Per trasferire un orto o tenerne una copia, scegli Impostazioni dell’orto → Esporta orto. Viene scaricato un solo file con bozze, lavori, semenzaio, note e foto. Nell’elenco degli orti, Importa un orto crea da quel file un nuovo orto di tua proprietà. Gli orti già presenti non cambiano mai.',
        'Il file non comprende le persone con cui l’orto è condiviso né il link del calendario. Se l’importazione elenca colture assenti da questo catalogo, l’orto si apre comunque, ma senza consigli né note di cura per quelle voci.',
      ],
      keywords:
        'nuovo orto terreno rinomina misure posizione regione città elimina cancellare esporta importa file copia trasferire garden',
    },
    phone: {
      title: 'Orientarsi nell’app sul telefono',
      summary:
        'La Panoramica mostra l’ultimo stato registrato dell’orto, con le prode, le compostiere e i lavori completati di recente.',
      details: [
        'Scegli Vedi mappa dell’orto o Semenzaio per consultare lo stato registrato. Apri una proda dall’elenco per vedere le sue aree oppure scegli Vedi mappa della proda per aprire il disegno.',
        'Apri Attività per vedere i lavori in ritardo, quelli di oggi e quelli in arrivo. Passa a Completate per rivedere quelli svolti. Apri un’attività pianificata per leggere le istruzioni, vedere l’anteprima o registrarne l’esecuzione.',
        'Usa Note per aprire il taccuino. Le Bozze e le Impostazioni dell’orto sono nella Panoramica. Il calendario completo è in Menu → Calendario.',
        'Per aprire Myco come un’app, aggiungilo alla schermata Home dal pulsante Condividi o dal menu del browser. Si apre poi a tutto schermo dalla sua icona. Su iPhone, la prima volta accedi di nuovo.',
      ],
      keywords:
        'telefono cellulare panoramica riepilogo mappa schede bozze impostazioni agenda mobile schermata home installa app icona',
    },
    sharing: {
      title: 'Condividere un orto e recuperare le modifiche',
      summary:
        'Il proprietario può concedere l’accesso in modifica tramite email. Myco salva automaticamente le modifiche valide e segnala eventuali conflitti se un’altra persona ha salvato una versione più recente.',
      details: [
        'Apri Impostazioni dell’orto → Condividi orto e inserisci l’indirizzo email confermato di un utente Myco già registrato. L’accesso è immediato. Il destinatario può aprire o aggiornare l’elenco degli orti per trovarlo.',
        'I collaboratori possono modificare le bozze dell’orto, registrarne i lavori ed esportarlo. Il proprietario rinomina l’orto, ne cambia la posizione, gestisce l’elenco dei collaboratori e può revocarne l’accesso. Per caricare le modifiche più recenti degli altri, apri l’elenco degli orti e scegli Ricarica questo orto.',
        'Per smettere di modificare un orto condiviso con te, scegli Impostazioni dell’orto → Lascia orto. L’orto esce dal tuo elenco; le bozze che hai creato restano nell’orto e il proprietario può condividerlo di nuovo con te.',
        'Se il salvataggio fallisce, scegli Riprova a salvare. Se Myco segnala una versione più recente, ricaricala e controllala prima di continuare. Se l’accesso è stato revocato, scarta le modifiche locali e ricarica l’elenco degli orti.',
        'Completa o scarta i campi incompleti se richiesto. Myco attende la fine dei salvataggi prima di cambiare orto o disconnetterti.',
      ],
      keywords:
        'invita accesso permessi utente collaboratore proprietario salvataggio errore conflitto sincronizzazione sharing',
    },
    drafts: {
      title: 'Creare e gestire le bozze',
      summary:
        'Una bozza con nome è una disposizione modificabile dell’orto. Usala per provare diversi impianti. Stato attuale mostra ciò che hai registrato.',
      details: [
        'Apri Bozze, scegli una bozza e seleziona Vai alla bozza. Il filtro Autore mostra inizialmente le tue bozze. Seleziona un altro autore o Tutti per trovare quelle condivise. Gli autori compaiono con l’email del loro account; chi ha lasciato l’orto compare come Ex membro.',
        'Nuova bozza parte dallo stato registrato di oggi o da un orto vuoto. Scegli Nuova bozza da questa versione mentre esamini una disposizione specifica, oppure Duplica bozza per copiare quella attiva.',
        'Seleziona il nome della bozza attiva per tornare all’elenco. Puoi rinominarla o eliminarla, vedere le attività collegate o registrarla senza pianificazione.',
        'Dopo aver registrato almeno un lavoro e concluso le attività in sospeso, scegli Chiudi bozza, nell’elenco delle bozze o sotto le attività di Pianifica bozza, dove si attiva quando sono state eseguite tutte. Usa Riapri bozza in Bozze chiuse per riprendere il lavoro.',
        'Quando modifichi le aree di una bozza, le bozze aperte create dopo si aggiornano da sole. Un’area che lì avevi già cambiato resta com’è, e una che non trova posto viene indicata sopra il disegno.',
        'Le bozze aperte seguono anche l’orto: quando registri un lavoro, una raccolta o una correzione, ogni bozza aperta prende il cambiamento dove era ancora uguale all’orto di prima. Dove l’avevi già cambiata resta com’è. La bozza da cui viene il lavoro non cambia, e quelle create dopo di lei ne prendono solo le piante tolte o tornate. Quello che non trova posto viene indicato sopra il disegno. Le bozze chiuse non cambiano.',
        'Myco salva le modifiche valide durante il lavoro. Le attività già pianificate e le registrazioni conservano la loro disposizione quando modifichi la bozza di origine. Quando la elimini, una spunta decide se togliere dal calendario anche le sue attività pianificate; i lavori registrati restano sempre.',
      ],
      keywords: 'versione progetto piano alternativa copia duplica salvataggio autore draft',
    },
    beds: {
      title: 'Disporre le prode ed esplorare il disegno',
      summary:
        'Le prode sono i rettangoli che contengono le aree di coltivazione. Seleziona una proda per modificarla in Bozze o ispezionarla nello Stato attuale.',
      details: [
        'In una bozza, scegli Aggiungi proda. Trascinala per spostarla o scegli Ridimensiona proda per mostrare le maniglie. Le prode seguono la griglia di 5 cm e devono rimanere entro l’orto senza sovrapporsi.',
        'Apri Modifica proda. In Impostazioni puoi immettere nome, dimensioni e posizione. In Altre azioni della proda puoi copiarla o eliminarla. Deselezionala per usare Incolla proda.',
        'Scorri con due dita o con la rotella per muovere la vista. Per lo zoom pizzica, oppure tieni premuto Ctrl o Cmd e gira la rotella. Con Sposta vista puoi trascinare la vista. Usa Inquadra selezione o Inquadra area per ingrandire un elemento, oppure Inquadra orto o Inquadra proda per tornare alla vista completa. Le misure seguono gli assi originali anche se la vista ruota.',
        'Ogni area mostra la coltura piantata e, se c’è spazio, la varietà. Se l’area è piccola il nome è abbreviato: ingrandisci per leggerlo intero. Nel disegno della proda i nomi stanno appena fuori dal bordo, accanto alla loro area o collegati da una linea: toccane uno per selezionarla. Il nome torna dentro l’area se questa non tocca un bordo o se fuori non c’è spazio; un’area troppo stretta mostra il suo numero. Il segno ↻ prima del nome indica un’area messa a dimora a scalare.',
        'Lo sfondo dell’orto ha il colore della terra e cambia con la stagione di oggi: più chiaro in primavera e in estate, più scuro in autunno e in inverno.',
        'Dalla tastiera, sul disegno, Maiusc e le frecce muovono la vista, + e - cambiano lo zoom e, in una bozza, Alt e le frecce spostano di 5 cm la proda selezionata.',
        'Riepilogo mostra il numero di prode, la loro superficie e il totale delle piante. Il riepilogo della proda mostra anche misure delle aree, file, quantità di seme, pacciamatura e consociazioni. I totali seguono la disposizione visualizzata.',
        'In Stato attuale, scegli Esamina proda e seleziona un’area per consultarne coltivazione e pacciamatura. Sul computer, puoi aprire una proda o inquadrare un’area con un doppio clic.',
        'Per rinominare una proda, selezionala in una bozza e scegli Rinomina proda accanto alla mappa. In Stato attuale, Rinomina proda è nel riepilogo della proda, o nella sua schermata se la apri dalla Panoramica sul telefono. Una proda non ancora registrata cambia nome solo in quella bozza. Per una proda registrata, il nuovo nome sostituisce il vecchio nei giorni precedenti, nelle bozze e nei lavori pianificati, e non viene registrata alcuna attività.',
      ],
      keywords:
        'disegno mappa griglia sposta ridimensiona ruota zoom allineamento superficie distanza riepilogo canvas',
    },
    areas: {
      title: 'Modificare le aree di coltivazione',
      summary:
        'Dividi una proda in aree con un metodo di impianto e una pacciamatura facoltativa. L’anteprima mostra come si dispongono nello spazio disponibile.',
      details: [
        'Apri una proda in Bozze e scegli Aggiungi area. Imposta la finalità e il metodo di impianto, poi seleziona l’area nel disegno per riaprire i suoi controlli.',
        'Trascina un’area per spostarla o usa Ridimensiona area e le maniglie. In Posizione e dimensioni dell’area puoi inserire valori precisi a partire dall’angolo originale in alto a sinistra della proda.',
        'Le aree sono numerate come nel disegno: da sinistra a destra, e dall’alto in basso quando una sta sopra l’altra. In una proda più lunga che larga si parte dall’alto. Se sposti, aggiungi o togli un’area, i numeri si aggiornano ovunque, anche nei lavori già registrati.',
        'Dividi l’area selezionata la separa in due se entrambe le parti entrano nella proda. Usa Rimuovi l’area selezionata per eliminarne una o Elimina tutte le aree, nel Riepilogo della proda, per eliminarle tutte con la relativa pacciamatura, dopo una conferma. Puoi annullare finché l’editor rimane aperto.',
        'Per rimettere la stessa coltura in un’area già piantata, selezionala e scegli Ripianta quest’area. Resta uguale, con distanze, pacciamatura e turni, ma è di nuovo da piantare: Pianifica bozza propone di sgombrare l’area di prima (Rimuovi le piante e Togli la pacciamatura, se ne ha ancora), poi i lavori di preparazione, la pacciamatura e la piantagione. La cronologia non cambia. Se in Pianifica bozza rimuovi uno di quei lavori, torna l’area di prima.',
        'Per togliere le piante o la pacciamatura da una o più aree senza cancellarle, scegli Rimuovi le piante o Togli la pacciamatura accanto al disegno, tocca le aree, oppure apri l’elenco e spuntale, e conferma con il pulsante che le conta. Rimuovi le piante lascia ogni area vuota al suo posto, con il suo nome e la sua pacciamatura. Togli la pacciamatura toglie tutti gli strati e lascia le piante. Si possono scegliere solo le aree che hanno piante, o pacciamatura. Un solo Annulla riporta tutto com’era.',
        'Quando un’area scelta ha piante segnate come morte o a fine ciclo, Rimuovi le piante chiede Quali piante: Tutte le piante, oppure Solo quelle morte o a fine ciclo. Con la seconda le altre piante restano, i posti liberati restano vuoti nell’area, e Pianifica bozza elenca il lavoro come Rimuovi 3 piante, con la coltura e l’area, o con le aree quando sono più di una.',
        'I posti rimasti vuoti dopo una raccolta, o dopo che le piante sono state tolte, sono anellini chiari sul disegno e non fanno nascere nessun lavoro. Per rimettere una piantina in alcuni di essi scegli Ripianta posti vuoti accanto al disegno e tocca gli anellini, anche in aree diverse: un altro tocco toglie il posto. Tutti i posti vuoti prende quelli delle aree toccate, o di tutta la proda se non ne hai toccata nessuna. Conferma con Ripianta 3 posti: un solo Annulla riporta tutto com’era, e Pianifica bozza propone il trapianto, o la semina, solo per quei posti.',
        'Il ridimensionamento può adattare le aree vicine. Si ferma se la disposizione uscirebbe dalla proda o non lascerebbe spazio sufficiente per lo schema di impianto e le distanze dai bordi.',
        'Per ridimensionare un’area senza spostare le piante, spunta Blocca le piante, accanto a Numero massimo di piante. Le piante restano dove sono e cambiano solo le distanze dai bordi; un bordo si ferma alle piante più esterne. Se sposti l’area, le piante la seguono. Il blocco vale finché non esci dalla proda.',
      ],
      keywords: 'rettangolo settore ridimensionare dividere coordinate rimuovere svuota area',
    },
    rows: {
      title: 'Coltivare in file e alternare le colture',
      summary:
        'Usa Coltivazione in file per disporre le singole piante. Puoi scegliere una sola coltura, alternare file intere o alternare le piante nella stessa fila.',
      details: [
        'Seleziona Coltura da raccolta, scegli una coltura ed eventualmente una varietà, poi imposta direzione e distanze. Le nuove aree partono con due file. Svuota Numero di file per calcolare quante file entrano con la distanza scelta.',
        'Sotto la coltura e la sua varietà, Tipologia (facoltativa) dice che tipo di seme o di piantina va nell’area, per esempio F1 o innestata. Propone le Tipologie che il Catalogo elenca per la varietà o, se non ne ha di sue, per la coltura. Ogni coltura di un’area mista ha la sua, e così una coltura da raccolta seminata a spaglio. La tipologia non cambia né le distanze né il numero di piante: i totali, il semenzaio e le statistiche vanno per coltura e varietà.',
        'In Schema, scegli Coltura singola, File alternate o Piante alternate nelle file. Ordina le colture nella sequenza. Tra una fila e l’altra puoi ripetere, sfalsare o invertire la sequenza. Per blocchi di colture distinti, usa aree separate. Con File alternate, la distanza tra le file mostrata sul disegno, e il suo avviso, è quella tra le file della stessa coltura.',
        'Distanze dai bordi imposta lo spazio tra i bordi dell’area e le piante più esterne: parte dal valore della coltura e può scendere fino a 0. Myco distribuisce le altre piante e le file in modo uniforme tra queste, sulla griglia, quindi possono stare più lontane di quanto scelto; se chiedi più file di quante ne entrano alla distanza scelta, le avvicina. Gli avvisi rossi indicano distanze ridotte.',
        'Numero massimo di piante, sotto le file, limita quante piante entrano nell’area. Un’area che potrebbe contenerne di più ne ha quel numero, distribuite su tutta l’area: le piante più esterne restano alle distanze dai bordi e gli spazi fra le altre si allargano. Con più colture il massimo le conta tutte insieme e non può essere inferiore al numero delle colture; con le piante alternate nelle file, l’area può fermarsi a qualche pianta in meno. Lascia vuoto il campo per riempire l’area.',
        'Controlla distanze effettive e quantità nell’anteprima e nel riepilogo della proda. Ripristina singole impostazioni ai valori salvati.',
        'Metti a dimora a scalare pianta subito una parte delle piantine e le altre più avanti nella stagione, una zona alla volta. Scegli quanti turni e i giorni fra l’uno e l’altro: i numeri sul disegno indicano il turno di ogni pianta. Gira i turni li dispone nell’altro verso: quelli per riga diventano per colonna, e viceversa. In Pianifica bozza ogni turno ha la sua data suggerita, che segue dal giorno in cui è stato piantato il turno precedente, e un pulsante per registrarlo da solo.',
        'Se hai già registrato l’area come piantata tutta insieme, scegli Dividi in turni sulla sua scheda verde in Pianifica bozza: il lavoro resta fatto nel suo giorno con le piante del primo turno, e gli altri turni tornano fra i lavori da fare. Il resto della proda non cambia.',
        'Per attivarlo su più aree insieme, scegli Più aree a scalare accanto al disegno, tocca le aree, oppure apri l’elenco e spuntale, imposta turni e giorni e premi Applica. Il disegno mostra i turni prima di applicarli, e un campo vuoto usa i valori del Catalogo per la coltura di ogni area. Ogni area va a turni per conto suo. Se passi a Pacciama più aree, le aree scelte restano scelte.',
        'I giorni fra i turni del Catalogo sono indicativi e non tengono conto del tuo clima e del tuo terreno. Regolati su come crescono le piante.',
      ],
      keywords:
        'distanza sesto impianto margini bordi consociazione misto cultivar varietà spaziatura interfilare scalare scalatura turni rows',
    },
    broadcast: {
      title: 'Semina a spaglio e sovescio',
      summary:
        'Usa Semina a spaglio per calcolare il peso dei semi da distribuire su un’area. Scegli una coltura da raccolta o un miscuglio per il sovescio.',
      details: [
        'Per una Coltura da raccolta, imposta Semina a spaglio nel Metodo di impianto e scegli una coltura con una varietà facoltativa. Per il Sovescio, scegli un miscuglio. Inserisci la Densità di semina in g/m² per calcolare il peso totale e quello di ogni componente.',
        'In Pianifica bozza, scegli Solo semina, Sovescio autunnale o Sovescio primaverile. Gli ultimi due profili pianificano insieme semina e sfalcio e suggeriscono un periodo per controllare le piante.',
        'Registra la semina prima dello sfalcio collegato. Registra lo sfalcio quando il sovescio ha smesso di crescere e hai distribuito il materiale sul terreno. Lo Stato attuale riflette la fine della coltura viva e il nuovo strato di pacciamatura.',
        'Riporta nella bozza o annulla lo sfalcio collegato prima di rimuovere la semina.',
      ],
      keywords: 'concime verde coltura di copertura semente miscela grammi taglio sfalcio green manure broadcast',
    },
    mulch: {
      title: 'Aggiungere strati di pacciamatura',
      summary:
        'Aggiungi materiali a un’area per pianificare la copertura del terreno. Gli strati seguono gli spostamenti e le dimensioni dell’area.',
      details: [
        'Seleziona un’area e scegli Aggiungi strato di pacciamatura. Scegli il materiale e ordina fino a otto strati dal basso verso l’alto. Rimuovi l’ultimo strato per lasciare l’area senza pacciamatura.',
        'Per mettere gli stessi strati su più aree, scegli Pacciama più aree accanto al disegno e tocca le aree, oppure apri l’elenco e spuntale. Sul computer puoi anche fare Maiusc e clic su una seconda area nel disegno; nell’elenco, Maiusc e clic prende anche le aree in mezzo. Aggiungi e ordina gli strati come in una sola area, decidi se la pacciamatura già presente resta sotto o viene sostituita, poi premi Applica. Un solo Annulla li toglie da tutte le aree.',
        'In Pianifica bozza, le aree di una proda con la stessa pacciamatura (stessi strati, nello stesso ordine e con le stesse quantità) hanno una sola attività, per esempio Pacciamatura · Aree 2–7. Se un’area ha uno strato in più, ha un’attività sua.',
        'Quando gli strati sono più di uno, Posa gli strati in date diverse, su quell’attività, ne fa una per ogni strato, dal basso, ciascuna con la sua data da programmare o registrare, anche passata. Registra prima lo strato sotto. Stato attuale mostra gli strati posati fino a quel momento.',
        'Myco lascia scoperto un raggio di 5 cm attorno a ogni pianta in fila. Nel disegno l’area ha il colore della sua pacciamatura: con due o più strati, per l’80% quello dello strato in cima e per il 20% quello dello strato subito sotto. Un materiale ha il colore dell’Aspetto scelto nel catalogo.',
        'Controlla la quantità stimata per lo strato. Per i materiali sfusi, lo spessore serve a stimare i litri. I teli si misurano in metri quadrati. I riepiloghi della proda e dell’orto mostrano i totali per materiale.',
        'I materiali organici e sintetici si trovano in Catalogo → Pacciamatura. Per la pacciamatura viva puoi usare le colture e le varietà abilitate. Lo strato registra la copertura senza aggiungere posizioni per le piante o pianificare lavori.',
      ],
      keywords: 'paglia compost foglie corteccia telo copertura suolo organica sintetica viva materiale mulch',
    },
    seedbed: {
      title: 'Seminare e trapiantare dal semenzaio',
      summary:
        'In Pianifica bozza, usa Pianificazione del semenzaio per programmare le semine. In Stato attuale → Semenzaio puoi vedere quante piantine restano dopo i lavori registrati.',
      details: [
        'Le aree in file si piantano con il Trapianto; se semini sul posto, scegli Semina diretta in Come si pianta, sotto la coltura, quando disegni l’area nella proda di una bozza, oppure sulla scheda dell’area in Pianifica bozza: è la stessa scelta. In un’area con più colture ogni coltura ha il suo metodo, la sua scheda e la sua data: puoi seminarne una lungo le sue file e trapiantare l’altra. Una coltura che è già nell’orto non ha niente da scegliere. Scegli il giorno sulla scheda: le piante sono già tutte selezionate. Per trapiantarle in più giorni, togline alcune e scegli per loro un’altra data. Indica quante piantine vengono dal semenzaio. Per scegliere molte piante insieme, usa Seleziona un intervallo, poi premi la prima pianta e l’ultima.',
        'Usa Pianifica la semina se devi ancora seminare. In Pianificazione del semenzaio puoi aggiungere semine senza destinazione o semi di riserva.',
        'Scegli una semina esistente per collegare più trapianti allo stesso lotto. Se il catalogo riporta una stima di sopravvivenza, controlla quanti semi in più vengono suggeriti prima di mettere in calendario una nuova semina.',
        'In Registra esecuzione, conferma le posizioni trapiantate e quante piantine sono venute dal semenzaio. Per altre rettifiche, usa Registra perdite o scarti in Stato attuale → Semenzaio.',
      ],
      keywords: 'vivaio piantine germinazione vassoio riserva scorta disponibilità bilancio seedbed transplant',
    },
    advice: {
      title: 'Consultare i consigli su colture e date',
      summary:
        'I consigli combinano il calendario regionale, i riferimenti del catalogo e la cronologia registrata. Usali per confrontare le colture e scegliere quando lavorare.',
      details: [
        'Consigli serve a pianificare: in una bozza, aprilo per scegliere cosa piantare, anche in un’area ancora occupata. Scegli la stagione da pianificare (primavera–estate o autunno–inverno) e la proda: ogni area dice cosa c’era prima e cosa evitare. Scelta un’area, Cosa piantare elenca le colture una per riga, in Consigliate, Da provare, Vanno bene e Meglio di no, con i miscugli in un gruppo Sovescio. La riga dice il nome e i mesi; aprila per leggere il motivo, le date e Prima di piantare: semenzaio, turni, anni di attesa, concimazione di fondo e profondità.',
        'Le stesse righe sono in Consigli dentro una proda, dove puoi usare una coltura se rispetta la disposizione dell’area; quella che la bozza ha già lì dice Già nella bozza. La rotazione usa le colture registrate sullo stesso terreno; il sovescio non conta come coltura precedente. Nei periodi senza registrazioni, la rotazione precedente è sconosciuta.',
        'Colture diverse della stessa famiglia entro 2 m l’una dall’altra nella stessa proda si passano parassiti e malattie. Consigli lo dice nel motivo di una coltura, per esempio Stessa famiglia (Solanaceae) entro 2 m: Pomodoro, e mette quella coltura in Meglio di no. Il Riepilogo proda le elenca sotto Stessa famiglia troppo vicina. Non contano le aree della stessa coltura, le coppie che il Catalogo indica come buone consociazioni, le altre prode e il sovescio. È un’avvertenza: non blocca nessuna scelta.',
        'Le proposte sono colture, senza le varietà: la varietà la scegli poi nei campi dell’area. Un sovescio è trattato come un miscuglio unico, senza consociazioni o avvisi per le singole colture. Come curare ciò che è già piantato o seminato si legge nello Stato attuale, non in Consigli.',
        'Il browser calcola le idee per le colture a partire dalla bozza corrente, dai riferimenti e dalla cronologia caricati. Le proposte e la stagione scelta sono temporanee. Quando applichi una proposta, la modifica alla bozza viene salvata automaticamente.',
        'Pianifica bozza mostra i prossimi periodi regionali utili e i tempi di crescita in semenzaio, se disponibili. Se manca un periodo comune, controlla le date per ciascuna coltura e scegli manualmente.',
        'Se sono disponibili dati lunari, il calendario evidenzia i giorni che corrispondono alla Preferenza lunare della coltura o della varietà. Puoi scegliere un’altra data in base al meteo, al terreno, alla maturità e alle piantine disponibili.',
      ],
      keywords:
        'suggerimenti raccomandazioni consociazione rotazione sole irrigazione concime profondità luna fase lunare advice',
    },
    activities: {
      title: 'Pianificare e registrare le attività',
      summary:
        'Metti in calendario il lavoro partendo da una bozza e registralo quando l’hai svolto. Ogni attività pianificata conserva la disposizione che hai confermato.',
      details: [
        'Scegli Pianifica bozza per rivedere il lavoro suggerito e aggiungere attività per l’intero orto, una proda o un’area. Assegna una data a ogni attività e rivedi le istruzioni: seguono la bozza, tranne quelle che modifichi o togli. Usa le date suggerite assegna la data suggerita alle attività che non ne hanno ancora una; Annulla toglie le date aggiunte.',
        'Usa Salva modifiche alla bozza per salvare con la bozza, per tutti i membri dell’orto, le attività non ancora in calendario. Usa Metti tutto in calendario per aggiungere al calendario i lavori confermati.',
        'Apri un’attività nel Calendario per cambiare data, note o lista delle operazioni, oppure per annullarla. Per cambiare la disposizione che applicherà, torna in Pianifica bozza, scegli Riporta nella bozza, poi rivedi l’attività e mettila di nuovo in calendario. Se la annulli, resta nel Calendario come annullata; Elimina attività la toglie per sempre.',
        'Spunta le operazioni per salvare i progressi. Una volta finito il lavoro, scegli Registra esecuzione, nell’attività o sulla sua scheda nel calendario completo se è per oggi o in ritardo, controlla data e quantità effettive se richieste, poi conferma. Cura e raccolta registrano il lavoro svolto. Disposizione, impianto e pacciamatura applicano la modifica pianificata per ciascuna attività.',
        'Per registrare più attività svolte nello stesso giorno, anche passato, selezionale in Pianifica bozza, oppure scegli Seleziona tutte in una proda, poi Registra selezionate. Vengono registrate tutte o nessuna. I trapianti entrano con tutte le loro piante, e un’area a scalare con il prossimo turno. Le semine in semenzaio si registrano una alla volta, con le loro quantità.',
        'Dall’elenco delle bozze puoi registrare un’intera bozza senza pianificazione.',
        'Scatta o scegli fino a tre foto nel modulo con cui registri il lavoro, raccolte e perdite comprese. Per aggiungerle dopo, scegli Aggiungi foto sull’attività svolta nel Calendario; con Modifica foto ne aggiungi altre o le togli. Se in un giorno hai completato più attività, nel Calendario trovi anche le Foto finali del giorno: dell’orto intero, o della proda che hai aperto. Le trovi anche nel calendario di Pianifica bozza, con tutte le prode lavorate quel giorno.',
      ],
      keywords:
        'lavori calendario promemoria programma completamento lista checklist data irrigazione raccolta scadenze task foto immagine fotocamera',
    },
    preparation: {
      title: 'Pianificare la preparazione del terreno',
      summary:
        'Il terreno si prepara con i Lavori di preparazione che creano una proda o ne cambiano le aree. Aprili in Pianifica bozza per controllare i tempi e che cosa distribuire per le loro colture.',
      details: [
        'Le aree di una proda da preparare hanno una sola attività Lavori di preparazione; quelle già programmate o registrate restano fuori. La data dei Lavori di preparazione vale per le aree che cambiano. Myco propone date da 10 a 15 giorni prima del primo trapianto con piante assegnate in quelle aree o, se non ci sono trapianti, della prima semina diretta con una data.',
        'Concimazione di fondo riporta, per ogni gruppo di aree con le stesse esigenze, le quantità di compost, letame e stallatico pellettato e un mix consigliato, già scelto. Puoi scegliere un altro materiale, cambiare una quantità o usare Aggiungi un materiale. Un concime granulare compare quando il prodotto è nel Catalogo con la dose dell’etichetta.',
        'Quanto distribuito negli ultimi 12 mesi viene scalato dalla dose. Registra esecuzione chiede che cosa hai distribuito davvero. Per un lavoro già svolto, scegli Inserisci gli apporti o Correggi gli apporti: li trovi sull’attività nel Calendario e sulla sua scheda verde in Pianifica bozza. Il lavoro resta registrato nel suo giorno.',
        'Quando una proda viene riusata per colture nuove, Pianifica bozza propone una Concimazione da fare prima dell’impianto. Scegli Non serve per metterla da parte.',
        'Fra i lavori di preparazione di una proda, per primi, trovi Togli la pacciamatura e Rimuovi le piante: uno per le aree a cui la bozza ha tolto la pacciamatura, uno per le aree da cui ha tolto le piante, per esempio Rimuovi le piante · Aree 2, 7–8, con una riga di istruzioni per ogni area e la sua coltura. Un’area cancellata che ha ancora piante o pacciamatura li ha tutti e due, ciascuno con la sua data, in qualsiasi ordine: resta in Stato attuale finché non sono registrati entrambi, poi sparisce. Questi due lavori stanno dentro la scheda Lavori di preparazione della proda, insieme alla Preparazione del terreno, che viene per ultima: tre schede uguali, ciascuna con la sua data e la sua casella. La casella accanto alla scheda Lavori di preparazione le seleziona tutte. La scheda chiusa dice quanti lavori restano da fare. Se al posto dell’area non c’è niente da preparare, la scheda Lavori di preparazione c’è lo stesso e contiene solo le rimozioni. Le rimozioni di un’area che resta sono schede a sé, come prima. Nelle istruzioni è indicata con il numero che aveva prima. Un’area nuova nello stesso posto si registra dopo, oppure insieme con Registra selezionate, che mette i lavori nell’ordine giusto. Un’area cancellata senza piante né pacciamatura fa parte dei Lavori di preparazione, come prima.',
      ],
      keywords:
        'terreno proda preparazione lavori ammendante apporto compost letame concime stallatico pellettato mix concimazione dose checklist',
    },
    dressing: {
      title: 'Come si calcola la concimazione di fondo',
      summary:
        'Le dosi sono indicative. Myco le calcola dalle colture e dalla superficie, senza conoscere il tuo terreno: non ne ha un’analisi e non sa che tessitura e che fertilità ha, né che cosa hai distribuito senza registrarlo. Se hai un’analisi del terreno o l’etichetta di un prodotto, segui quelle.',
      details: [
        'La quantità per un’area è la dose della coltura per metro quadro, moltiplicata per la superficie dell’intera area, bordi compresi. Poi si toglie quanto distribuito lì negli ultimi 12 mesi.',
        'La dose per metro quadro segue l’Apporto di concime organico della coltura nel Catalogo. Abbondante: 4 kg di compost, 4 kg di letame maturo o 250 g di stallatico pellettato. Medio: 2,5 kg, 3 kg o 150 g. Basso: 1 kg di compost, mentre letame e pellettato non sono adatti. Ogni quantità vale per quel materiale usato da solo.',
        'Se nel Catalogo c’è una dose per la coltura o per la varietà, vale quella, prima di tutto quella della varietà. 0 vuol dire che il materiale non è adatto, come il letame per aglio, cipolle e carote. Se nel Catalogo mancano sia la dose sia il livello di apporto, non viene consigliata nessuna quantità. Per un prodotto o una categoria con una dose propria si parte da quella.',
        'Un’area con più colture prende la media delle loro dosi ed esclude un materiale non adatto anche a una sola. Le aree con le stesse esigenze sono riunite e le quantità arrotondate.',
        'Il mix consigliato è metà dose di un materiale e metà di un altro: compost e letame per le colture con apporto abbondante, compost e pellettato per quelle con apporto medio, solo compost per quelle con apporto basso o quando letame e pellettato non sono adatti.',
        'Esempio: 6,5 m² di lattuga, che ha un apporto medio, chiedono 6,5 × 2,5 = circa 16 kg di solo compost, oppure un mix di 8,1 kg di compost e 490 g di pellettato.',
        'Quanto distribuito conta per 12 mesi su quel pezzo di terreno, anche se ridisegni le aree, e anche per gli altri materiali: mezza dose di compost dimezza la dose piena di letame. Dopo 12 mesi viene solo mostrato. Se il terreno è già coperto da compost o sfalcio, in partenza non è scelto nessun apporto.',
        'Le dosi sono una sintesi prudente di guide di orticoltura ed etichette, che non concordano tra loro, e le proporzioni del mix sono una nostra stima. Puoi cambiare le quantità in ogni attività, e un amministratore può cambiare le dosi nel Catalogo.',
      ],
      keywords:
        'calcolo formula dose quantità kg metro quadro compost letame pellettato concime mix analisi terreno avvertenza indicative fabbisogno',
    },
    care: {
      title: 'Cure dopo l’impianto',
      summary:
        'Le cure sono indicative. Myco calcola quando farle dal Catalogo e dai giorni passati dall’impianto, senza conoscere il tuo meteo, il tuo terreno e lo stato delle tue piante. Guarda le piante prima di intervenire. Per un trattamento decide l’etichetta del prodotto: a che cosa serve, la dose, le colture su cui si può usare e i giorni da aspettare prima della raccolta.',
      details: [
        'Nel Catalogo ogni famiglia, coltura e varietà ha un elenco in Cure dopo l’impianto: concimazione di copertura, trattamenti preventivi, protezione e ombreggiamento, lavori sulla pianta. Una cura può partire un certo numero di giorni dopo l’impianto, ripetersi, finire e avere i suoi mesi. Una coltura prende le cure della sua famiglia e una varietà quelle della sua coltura; ognuna può cambiare una cura o escluderla. L’irrigazione è un consiglio, nelle Indicazioni di irrigazione della coltura.',
        'Cure da fare elenca quello che le colture dell’orto chiedono adesso e nei prossimi sette giorni. La trovi in Menu → Lavori di oggi, in Attività sul telefono e nel pannello Calendario di Stato attuale. È calcolata ogni volta da ciò che risulta piantato: niente va in calendario da solo. Una cura è Da fare dal suo giorno in poi e non è mai in ritardo.',
        'Una riga è una cura per le sue colture, con ogni proda e le sue aree. Fatto la registra oggi o in un giorno passato; Programma la mette in calendario per un giorno. In entrambi i casi si salva un’attività di Cura per ogni proda, e puoi togliere la spunta alle aree che lasci fuori. Una cura in calendario dice il suo giorno: Registra fatto la completa per tutte le sue prode.',
        'Alcune cure si fanno in due passi, come stendere un tessuto non tessuto e poi toglierlo: sono una cura sola con due attività. Programma e Fatto sul primo passo propongono anche il secondo, già spuntato, con la sua data, che puoi cambiare. Se il primo si fa il giorno dell’impianto, è scritto nelle istruzioni dell’impianto e il secondo compare tra le cure, contando i giorni da quel giorno. Salta e Non seguire valgono per tutti e due i passi. Nel Catalogo li scrivi nella stessa cura, con Secondo passo.',
        'Quando registri una cura che si ripete, spunta Programma anche la prossima per mettere in calendario quella dopo. Senza, la cura torna da sola nell’elenco dopo i suoi giorni.',
        'Una concimazione di copertura può avere un materiale. Scegli un prodotto che nel Catalogo ha la dose della sua etichetta e la quantità viene compilata per i metri quadri delle aree spuntate; puoi cambiarla. Il catalogo delle cure non contiene dosi.',
        'Salta mette da parte una cura per questa volta: torna dopo il suo intervallo. Non seguire smette di proporla per quelle colture; la ritrovi in Cure non seguite, dove scegli Segui di nuovo. Annulla ritira l’ultima scelta.',
        'Il calendario completo segna con ✚ il giorno di ogni cura da fare, solo la prossima volta, ed elenca le cure del giorno o del mese che scegli. Un’area selezionata in Stato attuale, e ogni area di una proda sul telefono, mostrano tutte le cure delle sue colture con il prossimo giorno. Sotto, Indicazioni per la cura si apre per leggere esposizione, irrigazione, concimazione, i mesi in cui di solito si raccoglie e ciò che il Catalogo dice senza una data. Un’area a sovescio ha invece Indicazioni per il sovescio: le note del miscuglio nel Catalogo o, se non ci sono, quelle valide per ogni sovescio. Il riepilogo di una proda ha le stesse indicazioni per tutto ciò che la proda contiene.',
        'I giorni si contano dall’impianto o dal trapianto registrato per la coltura in quell’area. Se manca, vengono proposte solo le cure per mese. Le cure del giorno dell’impianto sono una riga delle istruzioni dell’impianto, della semina o del trapianto in Pianifica bozza.',
        'In Pianifica bozza la scheda di un impianto, di una semina o di un trapianto con una data elenca sotto Cure dopo l’impianto che cosa chiederanno le sue colture, ciascuna nel suo giorno; le date si spostano con l’impianto. Quando l’impianto è registrato, la stessa scheda elenca le sue Cure da fare con tutti i pulsanti, e Salta tutte mette da parte in un colpo tutte le cure elencate. Le cure non tengono mai aperta una bozza: Chiudi bozza non le aspetta. Una scheda e la sua proda diventano verdi quando i loro lavori sono eseguiti anche se restano cure, perciò un’etichetta gialla sulle loro righe, che resta quando sono chiuse, dice quante cure sono da fare ora o nei prossimi sette giorni.',
      ],
      keywords:
        'manutenzione cure concimazione copertura concime trattamento preventivo malattia rame zolfo protezione ombreggiamento rete tutore potatura sarchiatura rincalzatura promemoria salta seguire consigli etichetta avvertenza indicative',
    },
    mulchAdvice: {
      title: 'Consigli sulla pacciamatura',
      summary:
        'I consigli sulla pacciamatura sono indicativi. Myco li prende dal Catalogo e conta i giorni dall’impianto, senza conoscere il tuo meteo, il tuo terreno e lo stato delle tue piante. Guarda il terreno prima di coprirlo: caldo, umido e pulito dalle erbe. Le fonti non sono sempre d’accordo: dove divergono, il consiglio lo dice nelle note e Myco non ricorda niente.',
      details: [
        'Nel Catalogo, in Cure dopo l’impianto di una famiglia, di una coltura o di una varietà, una cura del tipo Pacciamatura dice se pacciamare (Consigliata, Facoltativa, Meglio senza), posata come (Materiale sfuso intorno alle piante, oppure Telo steso prima dell’impianto) e quando: quanti giorni dopo un trapianto, quanti dopo una semina diretta, fino a che giorno e in quali mesi. Ogni consiglio ha le sue note e può avere la sua fonte. Una coltura prende i consigli della sua famiglia e una varietà quelli della sua coltura; ognuna può cambiarli o escluderli.',
        'Mentre disegni una proda, se pacciamare lo leggi dove si posano gli strati: la riga che apre la pacciamatura di un’area, e Pacciama più aree, dicono il consiglio per le colture di quelle aree.',
        'In Pianifica bozza la scheda della pacciamatura elenca, sotto Consigli di pacciamatura, le colture delle sue aree, ognuna con ciò che dice il Catalogo, e i giorni consigliati per gli strati che posa. I giorni si contano dall’impianto: quello pianificato nella bozza, oppure quello registrato nell’orto. Finché l’impianto non ha una data non c’è un giorno consigliato. Un telo è consigliato nella settimana prima dell’impianto; un materiale sfuso dopo i suoi giorni e nei suoi mesi.',
        'Il calendario della scheda colora i giorni consigliati e Usa la data suggerita sceglie il primo. Usa le date suggerite dà alla pacciamatura il suo giorno dopo aver dato il loro agli impianti. Una pacciamatura su più aree prende il giorno che va bene a tutte le colture: il più tardo dei loro primi giorni.',
        'Una riga gialla dice quando la pacciamatura non segue il consiglio: è presto o tardi per una coltura, gli strati non sono posati come il consiglio chiede (materiale sfuso invece di telo, o il contrario), oppure la coltura sta meglio senza. Non blocca niente: puoi programmare e registrare comunque. Resta sulla scheda anche quando la pacciamatura è in calendario.',
        'Nell’orto, Cure da fare ricorda la pacciamatura consigliata di una coltura che sta in un’area senza strati, dal primo giorno consigliato fino alla fine del suo periodo. La riga ha solo Salta e Non seguire: la pacciamatura si posa in una bozza, aggiungendo lo strato all’area e pianificandola. Il promemoria sparisce quando l’area ha uno strato registrato o una pacciamatura in calendario. Un telo, una pacciamatura facoltativa e una coltura che sta meglio senza non vengono ricordati.',
        'Lo spessore non è un numero del consiglio: lo leggi a parole nelle note e lo scegli sullo strato.',
      ],
      keywords:
        'pacciamatura consigli paglia telo sfuso quando se giorno consigliato avviso giallo presto tardi meglio senza promemoria fonte indicativi avvertenza',
    },
    calendar: {
      title: 'Consultare il calendario e i periodi di raccolta',
      summary:
        'Il Calendario mostra il lavoro per data e permette di visitare l’orto nel tempo. Le indicazioni stagionali mostrano i periodi di coltivazione che si ripetono ogni anno nella regione.',
      details: [
        'In Stato attuale, apri il Calendario e scegli una data nel campo o nel mese. Il giorno mostra l’orto con tutti i lavori completati fino a quel momento; le frecce accanto a Inizio e Oggi portano alla data precedente o successiva con attività. Seleziona una voce sotto per esaminare la versione pianificata o registrata. Il calendario di una proda include anche i lavori per tutto l’orto.',
        'Scegli Apri il calendario completo o Menu → Calendario. In Attività puoi filtrare per orto, proda, stato o attività. Usa Tutte le date, consulta il mese o scegli un giorno. L’elenco parte dalle date più recenti. In stagione di raccolta indica quali colture controllare per verificare la maturità.',
        'Sul computer, Menu → Lavori di oggi elenca le attività dell’orto in ritardo e quelle in programma per oggi. Scegline una per aprirla sul calendario completo.',
        'Nella scheda Attività, usa Pianifica attività per partire dalla data selezionata. Se non hai una bozza aperta, scegline una. Puoi rivedere il lavoro proposto o aggiungere un’attività.',
        'Per i lavori che non cambiano l’orto, come montare l’irrigazione o le reti, usa Aggiungi attività: non serve una bozza. In Stato attuale si trova nella barra a sinistra, per la proda selezionata o per l’intero orto, e nel pannello Calendario; sul telefono è nella scheda Attività e in ogni proda. Se il lavoro è già stato fatto, oggi o in passato, viene registrato subito, anche con le foto.',
        'In Indicazioni stagionali, passa dalla vista mensile a quella annuale e filtra per coltura, varietà o attività. In questo orto limita l’elenco alle colture dell’orto. Se la tua regione non è coperta, scegli un calendario di riferimento disponibile.',
        'Chi possiede l’orto può attivare la sincronizzazione da Attività e aggiungere il link di sola lettura a Google Calendar o Apple Calendar. Sul telefono, la sincronizzazione è nel menu Strumenti. Puoi sostituire il link o disattivare la sincronizzazione.',
      ],
      keywords: 'agenda eventi mese anno planning periodo maturazione raccolta calendario stagionale ripeness work',
    },
    history: {
      title: 'Esaminare e correggere la cronologia',
      summary: 'Stato attuale mostra l’ultima disposizione completata alla data selezionata.',
      details: [
        'Usa il Calendario per navigare per data e aprire una disposizione pianificata o registrata. Lo Stato attuale cambia quando registri il lavoro svolto. Usa Oggi per tornare all’ultimo stato registrato.',
        'In Stato attuale vedi sul disegno le colture e le pacciamature registrate, con i totali nel Riepilogo e i lavori svolti nel Calendario. Che cosa c’era su un terreno negli anni scorsi lo dice Consigli, in una bozza, area per area.',
        'Un’area che una bozza mette a dimora a scalare mostra i turni anche qui: il segno ↻ prima del nome, il numero dei turni nel Riepilogo proda e, con l’area selezionata, il numero del turno su ogni posto, piantato o ancora da piantare.',
        'Scegli Correggi registrazione su una disposizione registrata, modifica i dati e scegli Salva correzione. Si aggiorna soltanto la registrazione selezionata. Annulla correzione ti riporta al lavoro precedente.',
        'Annulla attività toglie un lavoro registrato per errore: lo trovi scegliendo l’attività nel Calendario, oppure sulla sua scheda verde in Pianifica bozza. Il lavoro sparisce da quel giorno e da quelli successivi e torna fra quelli da fare, così puoi registrarlo di nuovo alla data giusta. Se un lavoro successivo dipende da questo, per esempio una raccolta, l’app dice quale togliere prima.',
        'Elimina registrazione rimuove dopo la conferma una disposizione registrata senza un’attività, per esempio una bozza registrata intera.',
        'Nelle aree piantate solo in parte, i cerchietti chiari sono i posti senza pianta: ancora da piantare o già liberati.',
      ],
      keywords:
        'cronologia annullare sbaglio posti vuoti passato rettifica correggere stato reale eventi elimina storico history',
    },
    outcomes: {
      title: 'Registrare raccolte parziali, finali e perdite',
      summary:
        'Usa la mappa della proda nello stato registrato di oggi per annotare cosa è successo alle piante in fila.',
      details: [
        'Apri la proda registrata, scegli Seleziona piante e tocca le piante nella mappa, anche in aree diverse: quelle già selezionate restano selezionate. Seleziona tutte e Seleziona coltura valgono per l’area scelta in Seleziona in, oppure per tutta la proda. Seleziona per fila vale per un’area.',
        'Con Registra raccolta parziale, le piante restano attive. Segna come raccolte libera le posizioni selezionate nello stato attuale. Si liberano anche nelle bozze aperte, che non propongono di ripiantarle: lo decidi tu, con Ripianta posti vuoti. Segna come morte e Segna a fine ciclo lasciano le piante al loro posto, con un segno sulla mappa: una piccola croce per una pianta morta, un puntino sbiadito per una a fine ciclo. I riepiloghi contano le piante vive e dicono accanto quante sono morte o a fine ciclo.',
        'Le piante a fine ciclo si possono ancora segnare come raccolte, come si fa con patate o cipolle. Una pianta morta non si può più selezionare. Per togliere dal terreno le piante segnate, usa Rimuovi le piante in una bozza: diventa un lavoro con la sua data. Un segno messo per errore sparisce eliminando la sua registrazione dal calendario.',
        'Scegli la data di oggi o una data precedente e aggiungi un commento se vuoi. Per una raccolta parziale o finale, puoi indicare il peso in grammi di ogni coltura, uno solo anche se le piante sono di più aree.',
        'Ritrovi la registrazione completata in Attività o nel Calendario. Le Statistiche delle piante mostrano i totali e il dettaglio per coltura nei riepiloghi e nelle schede delle aree.',
      ],
      keywords:
        'resa peso grammi raccolta parziale finale mortalità piante morte fine ciclo esaurite togliere estirpare perdite statistiche',
    },
    observations: {
      title: 'Prendere note e gestire le compostiere',
      summary:
        'Registra osservazioni con una data e una foto facoltativa. Disponi le compostiere in una bozza e registra quanto sono piene.',
      details: [
        'Apri Note o aggiungi una nota dall’orto, da una proda, da un’area, da una compostiera o dal semenzaio. Scegli la data, il luogo ed eventualmente una categoria. Scrivi la nota e, se vuoi, scatta o scegli una foto.',
        'Usa i filtri del taccuino per trovare le osservazioni. Usa i comandi di modifica o eliminazione sulla nota. Il luogo registrato nella nota rimane visibile anche se l’elemento viene rimosso.',
        'Apri una bozza e scegli Aggiungi compostiera sulla mappa dell’orto. Trascina una compostiera per spostarla, oppure selezionala per modificarla o rimuoverla. Pianifica bozza elenca poi ogni modifica come un lavoro a sé, da mettere in calendario o da registrare nel giorno in cui l’hai fatto.',
        'In Stato attuale seleziona una compostiera per vederne la capacità e la cronologia del riempimento. Scegli una percentuale e usa Salva livello di riempimento.',
      ],
      keywords: 'diario taccuino osservazioni foto immagine fotocamera filtro compost compostiera riempimento capacità',
    },
    catalogue: {
      title: 'Consultare e gestire il catalogo',
      summary:
        'Il Catalogo è condiviso tra gli orti. Le sezioni Piante, Pacciamatura e Prodotti raccolgono i riferimenti usati nei piani e nei consigli. Gli amministratori del catalogo possono gestire le voci.',
      details: [
        'Apri Menu → Catalogo. Cerca famiglie, colture, varietà, miscugli o materiali da pacciamatura. Segui i collegamenti alle voci correlate o usa Precedente e Successiva per scorrere l’elenco.',
        'Accanto alla ricerca, Colture ha il filtro Famiglia e Varietà il filtro Coltura: scegli una famiglia o una coltura per restringere l’elenco, oppure Tutte le famiglie o Tutte le colture per vederlo intero. Filtro e ricerca valgono insieme e restano come li hai lasciati mentre apri una voce. Su una famiglia, Mostra nell’elenco delle colture apre Colture filtrato per quella famiglia; su una coltura, Mostra nell’elenco delle varietà fa lo stesso per le sue varietà.',
        'Le schede delle colture riportano le distanze e possono includere cure, profondità di impianto, consociazioni, rotazioni, periodi stagionali e preferenze lunari. Le colture possono riprendere le distanze della famiglia e le varietà le impostazioni della coltura.',
        'Una coltura e una varietà possono elencare le loro Tipologie: i tipi di seme o di piantina in cui si trovano, per esempio F1, standard o innestata. Sono parole libere, fino a 20 per elenco, che un amministratore scrive nella scheda. Una varietà senza tipologie sue propone quelle della sua coltura. In un’area se ne sceglie una nel campo Tipologia.',
        'Gli amministratori usano le azioni disponibili per aggiungere, modificare o rimuovere le voci. I collegamenti ad altre voci possono impedirne la rimozione. Dopo aver salvato la voce, usa il globo accanto a un campo per gestirne il testo in inglese e in italiano.',
        'Nelle caselle di testo un amministratore trova quello che si legge nell’app, nella lingua dell’interfaccia, e quello che scrive cambia quel testo: l’altra lingua resta com’è. Gli amministratori possono aggiungere una foto a una varietà o a un prodotto.',
        'Le disposizioni e le registrazioni conservano i riferimenti acquisiti al salvataggio. Per usare i riferimenti più recenti della pacciamatura in una bozza, scegli Usa le impostazioni del catalogo sullo strato.',
      ],
      keywords:
        'catalogue scheda botanica specie varietà cultivar famiglia miscuglio amministratore traduzioni riferimenti',
    },
    preferences: {
      title: 'Account, lingua e scorciatoie',
      summary:
        'Apri Menu → Account per gestire la password, la sessione e la lingua dell’interfaccia. Il pulsante del tema e la scelta del tema nel Menu cambiano l’aspetto su questo dispositivo.',
      details: [
        'Accedi con l’email e la password che hai ricevuto; la prima volta Myco ti chiede di sceglierne una tua. Se la dimentichi, chiedi a chi ti ha dato accesso. Apri Account per vedere quale indirizzo stai usando, cambiare la password o uscire.',
        'In Lingua dell’interfaccia, scegli English, Italiano o Usa la lingua del browser. La scelta vale per il tuo account. Il tema segue il dispositivo finché non scegli Chiaro o Scuro nel Menu o non premi il pulsante del tema. Scegli Come il dispositivo per tornare a seguirlo.',
        'Sul computer, premi ? o scegli Menu → Scorciatoie da tastiera per vedere tutti i tasti. Usa Ctrl/Cmd+Z per annullare e Ctrl/Cmd+Maiusc+Z o Ctrl+Y per ripetere. Gli editor dell’orto e della proda conservano fino a 20 modifiche ciascuno finché rimangono aperti. Una nuova modifica azzera le azioni da ripetere.',
        'Con il disegno attivo, usa le frecce per selezionare, Invio per aprire ed Esc per deselezionare; Maiusc e le frecce muovono la vista, + e - cambiano lo zoom, Alt e le frecce spostano la proda selezionata. Usa Ctrl/Cmd+C e Ctrl/Cmd+V per copiare e incollare prode o aree. Puoi incollare un’area in un’altra proda dello stesso orto se c’è spazio. Canc o Backspace elimina la proda selezionata nell’editor dell’orto. Tra le piante di un trapianto, le frecce passano dall’una all’altra.',
      ],
      keywords:
        'accesso registrazione password dimenticata login logout preferenze interfaccia inglese italiano tema chiaro scuro tastiera annulla ripeti copia incolla',
    },
  } satisfies Record<keyof typeof englishGuide.topics, GuideTopic>,
};
