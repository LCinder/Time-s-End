# MAIN — Documento de diseño (GDD)

> Título provisional: **Time's End** (el nombre del repositorio; el definitivo está por decidir, ver §14).
> Documento vivo: se actualiza a medida que avanzamos.

## ★ PRIORIDAD Nº 1: el aspecto dibujado a mano

**Lo más importante del juego**, por encima de cualquier otra tarea: dibujos, escenarios, personajes, efectos y menús deben parecer **dibujos animados rubber hose dibujados a mano fotograma a fotograma**, al nivel de los ejemplos de Moylo que ha pasado el usuario (página de Steam y su X). Se rehace lo que haga falta.
- **Qué hay que conseguir** (de los ejemplos):
    - animación cuadro a cuadro (a doses), no marionetas de piezas que se deslizan;
    - línea de tinta fina y cálida, con color plano y una sola sombra;
    - escenarios pintados pero simples, con luz de foco teatral y fondo oscuro que se aparta;
    - efectos dibujados en blanco (estelas, smears, chispas) que se mueven a doses;
    - leve aberración de color en los bordes, como un acetato filmado.
- **Decisiones del usuario:** cada jefe conserva el color de su época (tren en blanco y negro, faro en sepia...). Los fotogramas se sacan de vídeo IA y se limpian, pero ahora mismo no hay créditos para vídeo (Magnific gratis, Higgsfield 0). Mientras tanto se generan **hojas de poses clave** con las 20 imágenes gratis al día.
- **Prueba descartada: la carrera de Tick con 4 poses clave generadas** (los recortes están en `art/tick-fbf/`). Al usuario le pareció peor que la marioneta. Con tan pocos dibujos, y tan distintos entre sí, el ciclo da saltos, la cara cambia en cada dibujo y las proporciones no casan. Lección: no se cambia la marioneta por dibujos IA sueltos. O hay ciclos completos y coherentes (de vídeo, o dibujados por una persona), o se mejora la marioneta.
- **Cómo lo hace Moylo** (análisis fotograma a fotograma de su reel de desarrollo):
    - Cada animación la dibuja un animador a mano. El propio reel enseña las tres fases: lápiz en sucio, línea limpia y color.
    - La carrera del personaje rojo tiene unos 12 dibujos distintos por ciclo, cada uno sostenido 2 fotogramas a 24 fps (a doses). Son siempre el mismo personaje con las mismas proporciones; lo que cambia es la forma: la capa ondea, el cuerpo se aplasta y se estira, las piernas se desdibujan.
    - Nunca hay piezas rígidas que se deslizan: el contorno entero se redibuja en cada dibujo.
    - El humo y los efectos son solo contorno (nubes con línea negra, sin relleno) que se deshacen en gotitas a lo largo de 8–12 dibujos.
    - Un golpe es una pose extrema sostenida, con efectos dibujados alrededor.
    - Conclusión: nuestras marionetas de PNG rígidos nunca darán esa sensación, y las poses IA sueltas tampoco (no son coherentes entre dibujos).
- **Plan acordado:** un dibujante hace el modelo de cada personaje (reposo, 2 poses extremas, hojas de manos, bocas y ojos, partes separadas). El juego lo convierte en vectores y lo redibuja 12 veces por segundo, deformando el propio dibujo. Los efectos los dibuja el código.
- **Prueba con Tick (sin dibujante todavía, con sus piezas actuales):**
    - `tools/art/vectorize.py --tones bw piezas.png --out public/art/vector` convierte cada pieza plana en contornos por tono (JSON, relleno par-impar). Antes limpia el dibujo: votación de 5 px entre tonos, motas de menos de 120 px absorbidas y simplificación de 0,7 px.
    - `src/rig/DrawnPart.ts` vuelve a rellenar esos contornos en un lienzo propio en cada dibujo (a doses), pasando cada punto por una deformación y por un temblor suave que cambia de un dibujo a otro. Las esquinas se redondean con curvas, para que la línea parezca entintada y no un polígono.
    - En Tick (`Player`):
        - el cuerpo se inclina al correr (arriba adelantado) y pesa abajo al pisar;
        - al subir se afina abajo como una gota y al caer se afina arriba;
        - en el dash, la mitad de atrás se estira en una estela;
        - al aterrizar tiembla como gelatina;
        - los guantes, los zapatos y la corona se aplastan y se doblan también.
    - Polvo y humo de solo contorno: un bulto de nube que se rompe en gotitas a mitad de su vida. Salen al pisar al correr, al saltar, al aterrizar y en el dash, se redibujan a doses y se quedan donde salieron.
    - Se carga en `BootScene`; con `?drawn=0` vuelven las piezas fijas.
    - **Pulido tras la revisión visual (agente):**
        - en la persecución Tick siempre mira hacia donde corre (← solo frena; antes se giraba y "corría de espaldas", con las punteras al revés);
        - hombros en el aro y caderas bajo la caja, con las mangueras siempre detrás del cuerpo; las manos se balancean por fuera de la esfera y en el dash van atrás, sin tapar la cara;
        - la cara, las 12 marcas, la corona, los hombros y las caderas siguen la deformación de la caja (`onCase`);
        - al ser golpeado o en el dash parpadea dibujo sí, dibujo no, en lugar de volverse transparente (se veían todas las capas);
        - nunca más fino que 1 : 1,35 y sin pose de acento mientras se gira;
        - la deformación se invierte bien durante el giro;
        - polvo más pequeño, apoyado en el suelo, y el del dash solo hacia atrás;
        - en el aire, el pie delantero recogido por delante y el trasero estirado; el péndulo más corto.
- **Cada decisión de arte se compara con los ejemplos.** Si algo parece recortable, rígido, digital o generado, no vale.

## 0. Cómo ejecutarlo

```powershell
npm install
npm run dev
```
Abre `http://localhost:5173`. Para la versión publicable: `npm run build` (genera `dist/`, que se puede subir a itch.io o GitHub Pages).

**Atajos para probar y diseñar** (parámetros en la URL):
| URL | Efecto |
|---|---|
| `?level=smokestack` | Salta el menú y va directo al nivel (también `newsreel-1`, `serial-1`, `singalong-1`, `memory-1`) |
| `?beat=200` | Empieza el nivel en ese beat (modo práctica) |
| `?diff=hard` | Fuerza una dificultad |
| `?debug=1` | Muestra el panel de depuración (beat, compás, próximos eventos…) |
| `?god=1` | **Modo prueba:** los golpes y las caídas no cuentan, así que puedes jugar el nivel entero (también con `F2` si la depuración está activada) |

Ejemplo: `http://localhost:5173/?level=smokestack&beat=204&debug=1` empieza justo antes del túnel.

**En móvil y tableta** (`src/ui/TouchControls.ts`): en pantallas táctiles salen controles sobre el juego, o se fuerzan con `?touch=1` (y se quitan con `?touch=0`).
- **Controles:** a la izquierda, una cruceta que sigue al dedo (se puede deslizar de ← a → sin levantarlo). A la derecha, **A** (saltar y aceptar), **B** (dash), **X** (disparar), **Y** (parry) y **II** (pausa).
- **Ritmo:** cada toque guarda el instante en que ocurrió, pasado al reloj del audio como las teclas, así que el ritmo se juzga igual de exacto. `Input` lee los toques nuevos en `update()`, sin cambiar las escenas.
- **Pantalla:** en vertical pide girar el móvil. El primer toque activa el sonido y pide pantalla completa en horizontal donde se puede (no en iPhone ni dentro de otra página). Sin zoom ni scroll al tocar.
- **Sonido en móvil:** los móviles solo dejan arrancar el sonido al terminar un gesto (levantar el dedo, un clic), no al tocar. Los niveles esperan al reloj del audio, así que sin esto no arrancaban. `AudioEngine.installUnlock()` (en `main.ts`) lo reintenta en cada gesto terminado hasta que suena, con un sonido mudo para el iPhone, y otra vez al volver a la página.
- **Errores en pantalla:** en táctil, cualquier error sale en una franja roja arriba (para mandar una captura); se quita al tocarla.
- **Pendiente:** probar la latencia en móviles reales (calibrar en Opciones), el rendimiento en gama media y botones que solo salgan cuando cada nivel los usa.

**Escenario de pruebas (sin parámetros):** en el título, el botón **▶ TEST STAGE** de arriba a la izquierda (o la tecla **T**, también en la pantalla "BIJOU PICTURES presents"). Se quita para la versión final con `"testStage": false` en `game.json`. Sirve también donde la dirección no lleva parámetros (por ejemplo, un enlace publicado). Ahí puedes:
- quitar o poner las vidas;
- cambiar la dificultad;
- entrar en cualquier nivel de plataformas o en el visor de personajes;
- en cada persecución, empezar desde el principio, desde cualquier marca de ensayo o unos beats antes de cada momento de la canción (billetes, picadora, paso a nivel, cucos, péndulo, agujas, depósito, llave, relojes fantasma, solo de silencio, túnel, el puente roto).

Al salir del nivel vuelves a esa lista. Dentro, `F2` pone y quita las vidas y `R` reinicia desde el mismo punto. Nada de lo que juegues ahí se guarda en las latas de película. Código: `src/scenes/TestScene.ts`.

**Jugar el capítulo 1 completo:** en el título, **NEW GAME** → elige una lata de película → introducción → el Bijou. **CONTINUE** te devuelve a donde lo dejaste.

**Teclas en partida:** `F1` muestra u oculta la depuración · `F2` activa o quita el modo prueba sin vidas (con la depuración activada) · `R` reinicia · `Esc` pausa. En el Bijou, `▲` mira y usa las cosas.
Con la depuración visible, `[` / `]` (o `-` / `+`) mueven el desfase de audio ±5 ms en caliente; el valor se guarda como la calibración.

**Calibración:** en el título, `↑/↓` elige entre **PLAY** y **CALIBRATE** (ver §10.1). Conviene calibrar una vez en cada ordenador (y cada vez que cambies de altavoces o auriculares, sobre todo si son Bluetooth).

**Canción:** *End of the Line* (hecha con Suno) está en `public/audio/smokestack/song.mp3`. El nivel está sincronizado con ella:
- mapa de tempo real de ~134 BPM, que acelera a ~137 en el estribillo final;
- cada palabra de la letra en su momento exacto;
- los peligros recolocados sobre su estructura.

Si el archivo no existe, suena la banda provisional generada por código. La letra está en `public/audio/smokestack/lyrics.txt` y el nivel se resincroniza con **un solo comando**, `npm run audio -- smokestack` (ver [tools/song-analysis](tools/song-analysis/README.md)). El brief original está en [docs/songs/old-smokestack-full-steam-ahead.md](docs/songs/old-smokestack-full-steam-ahead.md).

**Comprobaciones** (también se ejecutan en GitHub en cada cambio):
| Comando | Qué hace |
|---|---|
| `npm run audio -- <jefe>` | Mete la canción de un jefe en el juego: crea el nivel si no existe, instala Python la primera vez, escribe un borrador de letra si falta, sincroniza tempo y letra y comprueba el nivel |
| `npm run check` | Valida todos los JSON y revisa que cada nivel sea justo (ver §11.5). `-- --level <id>` para uno solo |
| `npm test` | Pruebas automáticas (Conductor, letra, anclajes, validación, comprobador) |
| `npm run build` | Compila (TypeScript + Vite) |

---

---

## 1. Visión

Un juego 2D para **navegador** con estética de **dibujos animados de los años 30** (estilo *rubber hose*: brazos de manguera, ojos de porción de tarta, guantes blancos, todo rebotando al ritmo). Cada nivel es un **corto animado** protagonizado por un jefe que **canta su propia canción**, y la letra **anuncia lo que va a pasar**: si el jefe canta *"what a shame if a piano fell on you…"*, un piano cae justo en el tiempo fuerte.

Los niveles alternan entre **derrotar al jefe** (duelos) y **huir / progresar** mientras el jefe te persigue (persecuciones, torres, etc.).

**Tema: el tiempo, su paso y la soledad.** Por fuera, el juego es alegre y rebotón, como los dibujos de los 30; por debajo, es melancólico. Ese contraste (canciones animadas con letras tristes) es muy de la época y es el tono de todo el juego: un reloj solo en un cine vacío que ayuda a otros solitarios a terminar su película.

**Inspiraciones:** el estilo de animación de los años 30 (Fleischer, Disney, Van Beuren) y la idea de los jefes que cantan en juegos de ritmo y plataformas.
**Regla legal:** todo es **original** (personajes, diseños, canciones y nombres). No copiamos personajes, diseños ni canciones de ningún juego o estudio existente.

### Pilares
1. **La canción ES el nivel.** Cada peligro está escrito en la letra y cae al compás.
2. **Memorable.** Cada jefe tiene un estilo musical, una mecánica y un momento estrella propios.
3. **Jefes implacables, pero justos.** Un *souls-like* mezclado con Cuphead y Billie Bust Up: cada jefe es un muro que se aprende a base de morir, con ataques densos que se superponen y van al ritmo. Todo peligro se avisa (con la letra, el aviso visual y el ritmo) antes de golpear, y todo tiene respuesta. Pocas vidas: perder una repite la fase y perder la última reinicia el combate.
4. **El detalle es obligatorio.** El juego es para venderlo: una mano al revés, un reflejo imposible o un pie que flota son fallos tan graves como un cuelgue, porque se notan al instante y abaratan todo. Cada personaje se revisa de cerca (manos, pies, cara, objetos, reflejos y sombras) en cada avance (§11.8, `boss-visual-review`).
5. **Configurable.** Dificultad, ritmo, eventos y niveles se definen en **JSON** que el autor puede editar sin tocar código.

---

## 2. Ideas clave (aprobadas)

| # | Idea | Descripción |
|---|------|-------------|
| 1 | **Pelotita que bota sobre la letra** | Subtítulos cantados al estilo de las *sing-along* de los 30: una pelotita salta de sílaba en sílaba marcando el ritmo. Es subtítulo y metrónomo a la vez. |
| 2 | **Las letras se vuelven físicas** | Las palabras clave ("COW!", "PIANO!") aparecen como letras de rótulo antiguo en el escenario: caen, aplastan o sirven de plataforma. |
| 3 | **Todo el mundo baila** | Árboles, casas, nubes y enemigos rebotan al compás (estirar y aplastar en cada beat). El escenario enseña el ritmo. |
| 4 | **La película como barra de vida** | Al recibir daño, la imagen se raya, parpadea y se quema. A 0, la película arde y aparece *"The End?"*. Al reintentar, la bobina se rebobina con efecto visual. |
| 5 | **El jefe reacciona** | Si fallas, se burla con una línea alternativa. Si vas bien, se pone nervioso: le tiembla la voz y la canción tartamudea. |
| 6 | **Progresión de color = historia de la animación** | Los primeros jefes son en blanco y negro (1928), después sepia, luego Technicolor de dos tonos y el final a todo color. |
| 7 | **Encore** | Al vencer a un jefe se desbloquea un remix más rápido y difícil de su canción. |
| 8 | **El cine se llena** | El mapa es la sala vacía del Bijou. Cada jefe al que le das su final se sienta en una butaca. Al terminar el juego, la sala está llena y todos ven juntos la última película: la de Tick. Es la medida visual del progreso… y de vencer a la soledad. |
| 9 | **Solos de silencio** | En momentos de cada canción la música se corta y solo se oye el tic-tac de Tick. Los peligros siguen cayendo en el beat y hay que mantener el ritmo **de memoria**. El péndulo de Tick sigue marcando el beat: es la única ayuda. |
| 10 | **La cuerda del reloj** | Tick va perdiendo cuerda. Cada acción a tiempo le da cuerda; si fallas mucho, el mundo se ralentiza un poco (imagen y música), como un reloj que se para. Es un "tiempo que se acaba" que se nota sin barra. |
| 11 | **Tu fantasma de antes** | Al reintentar, una silueta translúcida de tu intento anterior corre a tu lado. Nunca estás del todo solo: te acompaña quien fuiste hace un minuto. |
| 12 | **Las estaciones por la ventana** | Entre nivel y nivel, por la ventana de la cabina de proyección se ven pasar las estaciones (hojas, nieve, primavera). Refuerza la progresión de color por épocas: el tiempo pasa. |
| 13 | **Objetos perdidos** | En los niveles hay entradas de cine, cartas sin enviar y fotos del proyeccionista. Cuentan su historia sin texto: quién se fue, a quién esperaba. Se guardan en la cabina. |
| 14 | **Un final en silencio** | El último nivel no tiene enemigos. Es medianoche: la música se apaga instrumento a instrumento hasta que solo queda Tick marcando el ritmo en silencio… y algo le responde. |

---

## 3. Historia ✅

Une tres ideas: **el reloj de alguien que ya no está** (A), **el último minuto** (B) y **villanos que no quieren que su película acabe** (C).

**El punto de partida (A + B).** El viejo cine **"The Bijou"** cerró hace años. Su proyeccionista, Elias (nombre provisional), siguió yendo cada noche a proyectar películas para una sala vacía. Una noche no volvió. Su reloj de bolsillo, **Tick**, se quedó en la cabina de proyección y se paró a las **11:59**. Ahora Tick despierta en un cine polvoriento, solo. Todo el juego ocurre dentro de ese **último minuto antes de medianoche**: cada bobina que termina adelanta la aguja, y la última da las doce (*Time's End*).

**Los villanos (C).** Los personajes de las bobinas están atrapados repitiendo su corto para siempre, porque **acabar es ser olvidado**. Por eso se resisten, cantan y atacan. En el fondo, todos están solos, y cada uno encarna una cara del tiempo: las despedidas, la soledad, las oportunidades perdidas, envejecer, estar separados, esperar a alguien, la soledad con uno mismo… Vencerlos **no es destruirlos sino darles su final**: cuando termina su canción aparece *"That's all, folks?"*, el personaje se despide en paz y va a sentarse en una butaca del cine (idea 8).

**Los recuerdos.** Cada bobina es también un recuerdo de la vida de Elias, y sus miedos y nostalgias son los que dan forma a los villanos. Los objetos perdidos (idea 13) y las estaciones por la ventana (idea 12) van contando su historia sin palabras: quién se fue, a quién esperaba, qué tren no cogió.

**El final.** Medianoche. La sala está llena con todos los personajes a los que Tick dio su final. Se proyecta la última película, la de Tick, y llega el nivel en silencio (idea 14): solo Tick marcando el ritmo… hasta que algo le responde (un latido, o Elias). Agridulce.

- El **mapa del juego** es el propio cine, el Bijou: un mundo central que se recorre (§6.1). La esfera de Tick marca cuánto falta para medianoche.
- Cada nivel empieza con un **cartel de título** al estilo de los 30 y termina con *"That's all, folks?"*.

---

## 4. Protagonista ✅

**"Tick"**, un **reloj de bolsillo con patas** que tiene un **péndulo de metrónomo** colgando.
- El péndulo **oscila siempre al beat** (llega a su extremo en cada tiempo), así que es el indicador de ritmo integrado en el personaje.
- Las agujas del reloj le hacen de bigotito y giran solas.
- Tiene guantes blancos, zapatones y ojos de porción de tarta.
- Más adelante: la tapa se abrirá y cerrará al disparar (niveles Duel).
- Era el reloj de **Elias, el proyeccionista**. Sus agujas marcan las **11:59** al empezar y avanzan con cada bobina terminada.
- La **corona** (la ruedecita de dar cuerda) muestra cuánta cuerda le queda (idea 10).

---

## 5. Mecánicas de juego

### 5.1 Movimiento (libre)
- Correr, saltar (salto variable), agacharse y un *dash* corto.
- El movimiento es **libre**: lo que va al ritmo son los **peligros**, no tus pasos.

### 5.2 Acciones al ritmo (el corazón del juego)
Las acciones importantes se valoran según **lo cerca del beat** que las hagas:

| Acción | Fuera de ritmo | **A tiempo** |
|--------|----------------|--------------|
| Disparar | daño normal | **daño x2** + destello |
| Devolver objeto (*parry*) | falla / te golpea | **lo devuelve al jefe** |
| Saltar | salto normal | salto extra / sin coste de stamina (por decidir) |
| Dash | normal | invulnerabilidad más larga |

Las ventanas de tiempo son configurables (por ejemplo *perfect* ±50 ms y *good* ±100 ms) en `difficulty.json`.

### 5.3 Ataque según el nivel
- **Disparo** (duelos, vehículo).
- **Devolver objetos** (algunos jefes sin disparo: hay que devolver lo que lanzan, siempre a tiempo).
- **Sin ataque** (persecuciones: solo sobrevivir y llegar al final).

### 5.4 Vida
- La vida se representa con el **estado de la película** (idea 4). Base: 3 golpes, configurable.
- Al morir, el reinicio es rápido, con el efecto de rebobinado.

### 5.5 Mecánicas del tema (tiempo y soledad) ✅ en Smokestack
- **Solos de silencio** (idea 9): un evento de nivel, `silence`, corta la música durante unos compases (queda el tic-tac y, si acaso, un metrónomo muy bajo). Los peligros siguen en el beat. Las primeras veces se avisa con un cartel (*"Keep time!"*).
- **La cuerda** (idea 10): no sustituye a la vida (la película). Es un medidor aparte: cada acción a tiempo da cuerda y los fallos o el tiempo la gastan. Con poca cuerda, el mundo va un poco más lento: la música baja de tono y velocidad unos segundos y los peligros se ajustan para que siga siendo justo. Se recupera enseguida acertando. Debe sentirse, no castigar: dificultad configurable en `difficulty.json`.
- **El fantasma** (idea 11): se graba la posición de Tick en cada intento y, en el siguiente, se dibuja en translúcido. Se puede apagar en opciones.
- **Oportunidades únicas** (Mister Too-Late, §7): objetos que aparecen **un solo beat**; si no los coges, se pierden para esa partida. *(Pendiente: llega con su jefe.)*

**Implementación (capítulo 1):**
- **Solo de silencio:** evento `silence` en el JSON. En Smokestack está en el interludio tras el primer estribillo (beats 138–146). Tres beats antes avisa *"KEEP TIME!"*. Durante el solo se apaga la banda (una "puerta" de silencio en el audio) y la letra, y suena un tic-tac en cada beat.
- **La cuerda:**
  - Es la llave dorada que hay arriba a la derecha.
  - Se gasta 0,006 por beat. Un PERFECT da +0,09, un GOOD +0,05 y un golpe resta −0,18.
  - Vacía, la canción va al **85 % durante 4 beats** (baja de tono y los peligros también se ralentizan, porque todo va por beats), con el aviso *"WIND ME UP!"*. Después vuelve a 0,4.
  - Se ajusta por dificultad con un bloque opcional `"spring": { "drainPerBeat", "perfect", "good", "hit", "slowRate", "slowBeats" }` en `difficulty.json`.
  - Para ralentizar la canción entera, el Conductor admite tempo variable.
- **El fantasma:** se graba la posición de Tick en cada beat. En el siguiente intento, un Tick translúcido repite el anterior. Se apaga en OPTIONS.
- **Puntos de control:** eventos `cue` en el JSON. Smokestack tiene 6, en el inicio de cada sección. Al perder: ENTER rebobina al último, S al principio. Tras 3 derrotas en el mismo sitio se ofrece **REHEARSAL**: practicar ese tramo sin poder perder hasta el siguiente punto de control, y luego *"Now for real…"*.

---

## 6. Tipos de nivel

| Tipo | Vista / cámara | Objetivo |
|------|----------------|----------|
| **Duel** | Arena fija | Bajar la vida del jefe en varias fases (cada fase con un estilo musical distinto). |
| **Chase** | *Scroll* lateral automático; el jefe persigue desde detrás | Llegar al final de la canción. |
| **Tower** | *Scroll* vertical hacia arriba; algo sube por debajo | Subir hasta la cima antes de que te alcance (en el faro: la marea). |
| **Call & Response** | Arena fija | El jefe enseña un patrón en la estrofa y en el estribillo lo repite más rápido. Variante *Mirror*: el jefe repite **lo que haces tú** un compás después (The Echo). |
| **Last Call** | *Scroll* lateral con andenes y trenes que pasan | Las oportunidades (puertas de tren abiertas, billetes dorados, escalerillas) aparecen **un solo beat**. Cada una que coges le hace daño al jefe; las que pierdes, él las guarda en su colección y no vuelven en esa partida. |
| **Lullaby** (sigilo) | Arena o *scroll* lento | Moverte solo cuando la música suena fuerte; en los silencios, quieto o el jefe despierta. |
| **Vehicle** | *Scroll* lateral de disparos (biplano, tren, bañera…) | Sobrevivir y disparar al ritmo. |
| **Vaudeville** | Escenario de teatro | El público lanza cosas y el jefe presenta números del espectáculo. |
| **Newsreel** (entre jefes) | *Scroll* lateral rápido | Noticiario: corre-y-salta corto e intenso con carteles de noticiario y narrador. |
| **Serial** (entre jefes) | Plataformas | Historia por capítulos; cada uno acaba en *"To be continued…"*. |
| **Sing-along** (entre jefes) | Plataformas relajadas | Las palabras de la letra son las plataformas y la pelotita marca dónde saltar. |
| **Memory** (entre jefes) | Plataformas tranquilas, estilo cine mudo | Un recuerdo de Elias, con intertítulos; al final, un objeto perdido. |
| **Darkroom** (cambio de época) | Plataformas | En el cuarto de revelado, el color nuevo se filtra en el mundo a tu paso. |

### 6.1 La sala central: el Bijou ✅ capítulo 1
El cine es un **mundo que se recorre**, no un menú. Tick se mueve por él con los mismos controles que en los niveles, y todo baila al compás.

**Zonas** (se abren a medida que avanza el reloj de las 11:59):

| Zona | Qué hay |
|---|---|
| **Cabina de proyección** | Donde despierta Tick. El proyector, la mesa de Elias con los objetos perdidos recuperados y la ventana de las estaciones (idea 12) |
| **Sala (patio de butacas)** | La pantalla, el escenario y las butacas que se van llenando (idea 8) |
| **Vestíbulo** | Taquilla, puesto de palomitas, carteles de *"Coming Soon"*, el reloj de pie y la caja de objetos perdidos |
| **Anfiteatro y vigas del techo** | Zonas altas a las que se llega con plataformas |
| **Sótano: archivo de bobinas** | Oscuro, quizá inundado. El cuarto de revelado (Darkroom) |
| **Tejado y marquesina** | El final: medianoche bajo las estrellas, con las letras luminosas de la marquesina |

**Cómo se entra a los niveles**
- **Los jefes (las películas principales), por la pantalla**, con un ritual:
  1. Se consigue la bobina.
  2. Tick sube a la cabina y **enhebra la película en el proyector**: un minijuego corto de ritmo, girando los rodillos a tiempo, que ya enseña el ritmo del jefe.
  3. El haz se enciende y aparece el cartel del corto.
  4. Tick corre por el pasillo, salta al escenario y se lanza dentro de la imagen.
- **Los recuerdos, por los objetos de Elias**: su abrigo en el perchero, una fotografía, la caja de objetos perdidos…
- **Algunos jefes tienen además una entrada temática**: The Echo por el espejo del vestíbulo (dentro, el reflejo no te imita del todo), Grandfather Pendulum por el reloj de pie, Mister Too-Late por la taquilla y Miss Pirouette por una caja de música de objetos perdidos.

**Qué abre el paso: los fotogramas.** Están escondidos en los niveles entre jefes. Con suficientes fotogramas se **empalma la bobina** del siguiente jefe. Guiño: el cine va a 24 fotogramas por segundo, así que juntarlos es, literalmente, recuperar segundos de tiempo.

**Un cine que cuenta el tema**
- **Luz y polvo:** al principio todo está a oscuras y polvoriento. El polvo desaparece por donde pasa Tick y las zonas se iluminan al avanzar el reloj.
- **El órgano del cine** (un órgano de teatro de los 20) toca la música de la sala. Empieza con una nota temblorosa y **gana un instrumento por cada jefe liberado**: la soledad se oye.
- **Los jefes liberados son los habitantes de la sala.** Están sentados en sus butacas, comentan, dan pistas o simplemente están. El arco de la soledad a la compañía se vive aquí.
- **La marquesina** anuncia el siguiente estreno (*"NOW SHOWING: MISTER TOO-LATE"*).

### 6.2 Entre jefes: la sesión de cine ✅ capítulo 1
En los años 30 no se iba a ver una sola película: la sesión tenía **noticiario, corto, serial, a veces un corto para cantar y la película principal**. Cada capítulo del juego es una sesión completa, así el ritmo cambia constantemente y nunca es solo "entrar, jefe, repetir".

| Pieza de la sesión | Nivel |
|---|---|
| **Newsreel** | Corre-y-salta rápido con narrador entusiasta y saltos al ritmo de una marcha |
| **The Serial** | Plataformas por capítulos que continúan de una sesión a otra, cada uno acabado en suspense. Cuenta la juventud de Elias, o a Tick persiguiendo a una bobina fugitiva |
| **Sing-along short** | Las palabras son las plataformas y la pelotita marca el salto (la idea 1 llevada a un nivel entero). Relajado |
| **The Feature** | El jefe |

**Otros niveles de plataformas**
- **Recuerdos de Elias** (Memory): tranquilos y melancólicos, estilo cine mudo (*"Spring, 1912…"*), con música instrumental y plataformas que se mueven al ritmo. Terminan en un objeto perdido (idea 13).
- **El propio edificio:** llegar a una zona nueva exige plataformas de verdad, por las vigas sobre la sala, el telar detrás de la pantalla (cuerdas y sacos de arena que caen al ritmo), los conductos del aire, el archivo inundado o la marquesina con letras de neón que se encienden en el beat.
- **El cuarto de revelado** (Darkroom): marca cada cambio de época. Luz roja, bandejas de revelador e imágenes que aparecen a tu paso, mientras el color nuevo se filtra en el mundo.
- **La bobina fugitiva:** persecución al revés por todo el cine; esta vez Tick persigue.
- **Minijuegos de la sala** (cortos y opcionales): la máquina de palomitas (cada palomita salta en el beat), la taquilla y enhebrar el proyector.

**Qué hay en el capítulo 1** (`public/data/story.json`):
- **Las cuatro piezas de la sesión:**
  - *BIJOU NEWS: The Bijou Closes Its Doors* (`newsreel-1`, con *scroll* automático y titulares que cuentan el cierre del cine).
  - *THE RUNAWAY REEL, Chapter One* (`serial-1`): persigues a una bobina con ojos por los tejados, que se escapa en un tren. Es también "la bobina fugitiva".
  - *FOLLOW THE BOUNCING BALL* (`singalong-1`): canción original en la que 17 palabras gritadas son las plataformas.
  - *A MEMORY: The Station, 1912* (`memory-1`): Elias pierde el tren de las 11:59, y su billete sin usar queda sobre la mesa de la cabina.
- **El edificio como nivel:** las vigas del techo, con tablones al ritmo, una viga móvil, sacos de arena y 3 fotogramas. Al llegar al final se suelta la escalera de cuerda, que queda como atajo.
- **Minijuegos de ritmo**, de unos 20 s cada uno:
  - **Cómo funcionan:** las notas llegan por una tira de película y **cada acierto toca la siguiente nota de una melodía**, así que una buena partida suena bien y un fallo deja un hueco. Hay combo, con un "ding" que sube de tono, y rango S/A/B/C.
  - **Palomitas** (llamada y respuesta): la máquina toca un ritmo (*LISTEN*) y tú lo repites (*YOUR TURN!*); si fallas, una palomita le da a Tick en la cabeza.
  - **Taquilla:** sellar tickets con ritmos cada vez más densos.
  - **Enhebrar el proyector:** es el ritual. Usa el tempo del jefe y hace falta el 70 %.
  - **Premio:** las palomitas y la taquilla dan 1 fotograma con rango B y 2 con rango A o más.
- **Fotogramas:** hay 28 y la bobina necesita 12.
- **Adelantos de capítulos futuros**, que se pueden mirar pero aún no se abren: el cuarto de revelado del sótano (Darkroom), el espejo del vestíbulo (The Echo), el reloj de pie (Grandfather Pendulum) y la trampilla del tejado. *El nivel Darkroom llega con el primer cambio de época (capítulo 3).* La caja de música de objetos perdidos se abre en el capítulo 2.

**Qué hay en el capítulo 2** (de momento, solo el jefe):
- **Se entra por la caja de música de objetos perdidos** (`"entry": "lostfound"` en `story.json`), que se abre en cuanto Old Smokestack tiene su final. No hace falta bobina: el empalmador y el proyector dicen que la música viene del vestíbulo, y el marcador pone *♪ THE LOST & FOUND*.
- **Su final en la sala:** la tapa se abre, Miss Pirouette sale y se queda bailando, diminuta, encima de la caja (y hace una reverencia si Tick se acerca). El órgano gana una melodía, el reloj avanza 7 segundos, la nieve se derrite y llega la primavera. Deja en la caja su objeto perdido, que va a la mesa de Elias: *A faded photograph* ("Rose, 1929. Same time tomorrow?"). La marquesina anuncia a Mister Too-Late.
- **Después:** la caja ofrece otro baile, y el duelo aparece en el programa.
- **Falta:** las piezas de la sesión del capítulo 2 (noticiario, serial, canción y recuerdo).

**Un capítulo tipo**
1. **Recorrido** por el edificio hasta la zona nueva.
2. **Intermedio:** noticiario, capítulo del serial o corto para cantar. Se ganan fotogramas.
3. **Recuerdo de Elias** (opcional): la historia y un objeto perdido.
4. **Bobina:** se empalma, se enhebra el proyector y Tick salta a la pantalla.
5. **El jefe** y su final.
6. **De vuelta en la sala:** el jefe se sienta en su butaca, el órgano gana un instrumento, la aguja avanza y la estación cambia por la ventana.

### 6.3 Guardar, volver y empezar rápido ✅
**Principio:** nunca hay que repetir lo que ya has hecho para volver a lo que estabas haciendo. **Objetivo:** desde que abres el juego hasta que estás jugando lo que dejaste, menos de 10 segundos.

**Guardado automático**
- Se guarda al terminar cada nivel, al entrar en cada zona de la sala y al coger cada coleccionable.
- Hay **3 partidas**, presentadas como 3 latas de película (*Reel A, B y C*).
- Las opciones y la calibración van aparte: son del ordenador, no de la partida.

**Pantalla de título**
- **CONTINUE** (por defecto): vuelve exactamente a donde estabas. Si cerraste a mitad de un nivel, pregunta *"Resume FULL STEAM AHEAD?"* y empieza en su último punto de control.
- **NEW GAME**.
- **PROGRAMME:** el programa de mano del cine, que hace de **selector de niveles**. Contiene todo lo desbloqueado (jefes, noticiarios, capítulos del serial, cortos para cantar y recuerdos), con el mejor rango y los fotogramas encontrados en cada uno. Elegir algo **lleva directo al nivel**, sin recorrido ni ritual. También se abre desde la pausa en la sala.
- **CALIBRATE** y **OPTIONS**.

**Al perder**
- **Nunca te devuelve a la sala.** Se rebobina y reintentas al instante, como ahora.
- **Puntos de control:**
  - en los duelos, uno por fase (cada vuelta de llave, cada vuelta del reloj de arena…);
  - en los niveles largos, **marcas de cambio de bobina**: los circulitos que aparecían en la esquina de los fotogramas antiguos para avisar al proyeccionista. Son el punto de control.
- **Ensayo:** tras 3 derrotas en el mismo sitio, se ofrece *"Rehearsal"*, practicar desde esa sección sin penalización (lo que ahora hace `?beat=`).

**Lo largo solo una vez**
- **Ritual del proyector:** completo la primera vez. Después, el proyector se queda enhebrado y Tick salta directamente.
- **Escenas:** toda escena o ritual ya visto se salta **manteniendo pulsado** un botón, para no saltarlo sin querer.
- **Atajos en el edificio:** cada recorrido abre un atajo al completarlo (una cuerda que cae, el montaplatos del servicio, una escalera). Se recorre una vez.
- **Rejugar a un jefe sin menús:** se habla con él en su butaca para volver a jugar su película (y su encore, cuando se desbloquee).

**Si vuelves después de un tiempo**
- Si han pasado varios días, un intertítulo de cine mudo resume dónde estabas: *"Previously at the Bijou…"*.
- El siguiente capítulo del serial empieza con *"Previously…"*.

**Técnica**
- **Rendimiento:**
  - El decorado fijo (paredes, muebles, butacas, mapas de los niveles, horizontes) se dibuja una vez y se "hornea" en texturas (`src/fx/bake.ts`). El polvo solo se redibuja cuando cambia, y en los niveles solo se dibuja lo que está en pantalla.
  - La física de Tick se divide en pasos pequeños cuando el ordenador va lento, así que nunca va a cámara lenta.
- La partida se guarda en el navegador (`localStorage`, clave `timesend.save.<A|B|C>.v1`), con número de versión para poder migrarla y siempre con try/catch, igual que la calibración.
- Contiene:
  - el progreso del reloj;
  - los niveles completados y su mejor rango;
  - los fotogramas, objetos perdidos, atajos y bobinas enhebradas;
  - la zona y el punto de la sala donde estabas;
  - el nivel y el punto de control si cerraste a mitad.
- Más adelante: exportar e importar la partida como código de texto para pasarla a otro ordenador.


---

## 7. Jefes

Cada jefe encarna **una cara del tiempo o de la soledad**, tiene una mecánica que la cuenta y canta sobre ella con una canción animada y una letra con fondo triste. Vencerlo es darle su final (§3).

| # | Jefe | Tema | Tipo de nivel | Época / paleta | Estilo musical |
|---|------|------|---------------|----------------|----------------|
| 1 | **Old Smokestack** | Las despedidas | Chase | 1928 B/N | Ragtime / swing de tren |
| 2 | **Miss Pirouette** | La soledad | Duel | 1928 B/N | Vals de caja de música → minueto → vals frenético |
| 3 | **Mister Too-Late** | Las oportunidades perdidas | Last Call | 1930 sepia | Blues lento de andén → ragtime con prisa |
| 4 | **Grandfather Pendulum** | Envejecer | Duel con plataformas | 1930 sepia | Marcha solemne que se va ralentizando |
| 5 | **The Hourglass Sisters** | Estar separados | Duel (la gravedad se invierte) | 1932 Technicolor de dos tonos | Dueto de *close harmony* (estilo hermanas de los 30) |
| 6 | **The Lighthouse Keeper** (va justo después de Miss Pirouette: es el tercer jefe que se juega) | Esperar a alguien | Tower | 1930 sepia puro (ladrillo marrón oscuro frío) | Saloma marinera en 6/8 (acordeón, la sirena del faro como segunda voz) |
| 7 | **The Echo** | La soledad con uno mismo | Call & Response (*Mirror*) | 1935 todo color | Swing a dos voces (Tick y su sombra) |
| 8 | **Maestro Baton / The Last Reel** | El fin del tiempo | Chase → Duel → nivel en silencio | 1935 todo color | Big band / popurrí de todos los jefes |
| extra | **Lady Lullamoon** | El insomnio, la noche sola | Lullaby | 1932 | Nana / vals |
| extra | **Sir Tear-Off** | Los días que pasan | Chase | 1930 | Cambia de estilo con cada estación |

**1. Old Smokestack (las despedidas).** El último tren, el que se lleva a la gente que no vuelve. La persecución ya existe; solo se le añade este trasfondo. Es el mismo tren que perdió Mister Too-Late. *Momento estrella:* el puente roto, el tren que nunca llega.

**2. Miss Pirouette (la soledad)** — *sustituye a Madame Gramola.* ✅ ficha aprobada · en construcción
- **Concepto:** una bailarina diminuta de porcelana dentro de una caja de música. Lleva cincuenta años bailando la misma melodía, sola, esperando que alguien abra la tapa.
  - **Silueta:** cara de porcelana con una grieta, moño alto con tiara, corpiño con cordones, tutú de campana, brazos de manguera en quinta posición, zapatillas de punta y una llave de corazón clavada en la espalda.
  - **Carácter:** una diva orgullosa y frágil que finge no necesitar a nadie. Se burla con desdén elegante y, cuando vas bien, se pone nerviosa y se le escapa un paso.
  - Se llega por la caja de música de objetos perdidos del Bijou.
- **Nivel Duel dentro de la caja de música** (arena fija):
  - **Escenario:** suelo de terciopelo con la plataforma giratoria en el centro, el cilindro de púas y el peine de metal al fondo, el espejo de la tapa arriba y compartimentos de terciopelo como plataformas. La luz entra por la tapa.
  - **Daño:** Tick no dispara. Le devuelve sus notas a tiempo (parry en el beat) y cada una le quita cuerda (PERFECT 0,048 · 0,058 · 0,051 por vuelta; GOOD 0,032 · 0,038 · 0,034: un 60 % más que antes, que tenía demasiada vida). Su vida es la llave de su espalda, que gira hacia atrás.
  - **Ritmo:** la música va en 3/4 y los peligros caen en el "UN-dos-tres".
- **Tres fases, tres vueltas de llave**, cada una más rápida:
  1. **Vals de caja de música:** notas, el giro del tutú y su reflejo. A mitad de fase la tapa se cierra y llega un solo de silencio a oscuras.
  2. **Minueto:** la plataforma gira y bailan en pareja (llamada y respuesta: ella marca 3 pasos y Tick los repite).
  3. **Vals frenético:** todo a la vez y su reflejo sale del espejo.

  Entre fases ella misma se da cuerda ("Click! Click! Wind me up again!") y el tempo sube. Si no le has quitado bastante cuerda, la sección se repite.
- **Momento estrella y final:** se le acaba la cuerda, la melodía se frena hasta pararse y, por primera vez, alguien la está mirando. Hace una reverencia ante Tick.
- **Eventos aprobados:** notas del peine, giro del tutú, fouettés, el espejo, la tapa que se cierra, las púas del cilindro, polillas, los ramos del público que nunca vino, el minueto en pareja, los cojines de terciopelo y un objeto perdido de Elias como recompensa.
- **Canción** (hecha con Suno): *Mirror on the Lid*, vals en 3/4 (unas 187 negras por minuto, el mismo tempo toda la canción) de 4:30 con soprano de opereta de los años 20 y caja de música, pensada para la batalla: tres vueltas de cinco estrofas, cada una seguida de unos compases instrumentales. La letra anuncia cada ataque. El original está en `art/pirouette/song-source.mp3` y su instrumental separado en `art/pirouette/song-instrumental.mp3`; la letra en `public/audio/pirouette/lyrics.txt`; el estilo y la letra para Suno en `art/pirouette/SUNO.md`; cómo se prepara para el juego en [tools/duel-song](tools/duel-song/README.md).
- **Personaje:** hoja de piezas generada con Magnific, versión D (más caricaturizada, estilo 1930): `art/pirouette/01.jpg`, recortada en blanco y negro con `npm run art -- pirouette` (piezas `pirBody`, `pirTiara`, `pirKey`, tres guantes y `pirShoe`, con sus puntos de anclaje en `art/pirouette/textures.json`).
  - **Marioneta propia** (`src/entities/Pirouette.ts`), distinta de la del tren: de frente, sobre las puntas.
    - **Siempre de frente, giros "de papel":** la cabeza no gira sobre su eje (una cara que se deslizaba por la cabeza mientras el pelo se quedaba quieto quedaba rarísimo). En las piruetas y los fouettés, todo el dibujo se estrecha hasta ser una línea y se abre al revés, una y otra vez, como en los dibujos de los 30, con líneas de giro blancas alrededor del tutú. Manos y pies tienen profundidad solo para saber si van delante o detrás de ella.
    - **Las manos, del lado correcto:** el guante dibujado es una mano derecha vista desde la palma (pulgar a su derecha). Su mano derecha (a la izquierda de la pantalla) lo usa tal cual y la izquierda, en espejo; vista de espaldas, al revés. Con los brazos en alto el pulgar queda hacia dentro; con los brazos caídos, hacia fuera.
    - **Brazos y piernas de manguera** con los guantes y las zapatillas de punta dibujados. En quinta posición (la pose de caja de música) los codos se abren y los brazos rodean la cabeza, sin cruzarle la cara. Muelles hacia cada pose, en pasos pequeños para que nunca se descontrolen.
    - **Poses:** caja de música (girando despacio con los brazos en quinta), cantando, pirueta, fouettés, arabesque (de perfil), lanzar una nota (con la mano del lado de Tick), darse cuerda, risita, perder el equilibrio, reverencia, se le acaba la cuerda y la última reverencia.
    - **Vals:** se eleva en el primer tiempo de cada compás de 3.
    - **La llave de corazón** sobresale de su espalda y gira sobre su eje: deprisa al darse cuerda, despacio hacia atrás mientras baila, y quieta cuando se acaba.
    - **La cara:** el mismo sistema de expresiones que el tren, con pestañas, labios pintados y colorete, y expresiones propias: altiva, coqueta, ofendida, risita, diva y tierna.
  - Se ve en el visor de personajes (`?puppet=pirouette`, o desde el escenario de pruebas → Puppet viewer, ← →).
- **El escenario: el interior de la caja de música** (`src/world/MusicBox.ts`). Fondo y piezas generados con Magnific y pasados a blanco y negro (`art/pirouette/02.jpg`, el fondo, tipo `"picture"`; `03.jpg`, las piezas):
  - **Fondo fijo de 1280×720:** pared del fondo de terciopelo capitoné, alas laterales curvas, el mecanismo (cilindro y peine) al pie de la pared, telarañas y la tapa abierta arriba con un espejo ovalado.
  - **Encima, lo que se mueve:**
    - la plataforma giratoria donde baila (unas tachuelas de latón dan la vuelta al borde cuando gira);
    - dos cojines de terciopelo que son plataformas para Tick y pueden subir sobre un muelle enorme;
    - el haz de luz que entra por la tapa, con polvo flotando que brilla al ritmo (`lid` lo apaga);
    - chispas en los dientes del peine cuando suena una nota;
    - **su reflejo** en el óvalo de la tapa, pequeño y desvaído. El espejo está detrás de ella, así que muestra **su espalda**: pelo, moño, la llave y la espalda del corpiño, con las manos en el mismo lado de la pantalla que ella y vistas por el dorso.
  - **Piezas para los eventos,** ya recortadas: la nota de latón (el proyectil), la polilla y el ramo de rosas.
  - **Vista previa** para pasear por la caja con Tick (← → Z): `?stage=pirouette`, o en el escenario de pruebas → *Miss Pirouette: the music box* (`src/scenes/MusicBoxScene.ts`). Ella va haciendo su repertorio y lanza una nota de vez en cuando; no hay combate.
- **El duelo** (`src/scenes/DuelScene.ts`, datos en `public/data/levels/pirouette.json`): en el juego, por la caja de objetos perdidos del Bijou (capítulo 2); para probar, `?duel=pirouette` o el escenario de pruebas → *THE LAST PIROUETTE*.
  - **Su vida es su cuerda:** la barra de arriba, con una llave por cada vuelta que le queda.
  - **La canción se adapta a lo que dure el combate (estrofas y estribillos).** Cada vuelta tiene cinco estrofas (`sections`), cada una con su nombre (aparece bajo la barra) y su tonalidad.
    - **Cada estrofa suena entera una vez** (beats 0 … `beats`), tal cual en la canción, con los ataques que anuncia su letra.
    - **Después, su estribillo instrumental** (los últimos 8 compases, `loopFrom` … final; 4 en las estrofas cortas) se repite, sin la voz y en espejo la primera vez y una sí y otra no (izquierda y derecha cambiadas), mientras su cuerda siga por encima del umbral de la estrofa (`until`; por defecto repartido: 0,8, 0,6, 0,4, 0,2 y 0). En cuanto baja, al acabar ese estribillo entra la siguiente estrofa cantada.
    - Así **la letra nunca se desincroniza**, dure el combate 1 minuto o 20: cada verso suena cuando pasa lo que anuncia. Quien juega muy bien oye la canción de corrido; quien se atasca oye el estribillo, como un disco rayado de caja de música, y practica justo el ataque que la letra acaba de anunciar.
    - **La canción grabada** (`audio` de cada vuelta en el JSON): `p1.mp3`, `p2.mp3` y `p3.mp3` en `public/audio/pirouette/` tienen las estrofas seguidas (el beat 0 de la vuelta cae en el segundo `at`), y `p1-loop.mp3`… la misma música sin la voz, separada con un modelo (UVR MDX-Net), para los estribillos. Cada trozo se programa con Web Audio en el beat exacto, con 6 ms de fundido en cada empalme. `loopAt` toma el estribillo de otros compases de la misma melodía cuando empalman mejor con la vuelta a la canción (medido por armonía).
    - **Siempre a tempo con la música:** el tempo de Suno se mueve un poco (hasta un tiempo de desfase al final de una vuelta con un tempo fijo). Por eso cada estrofa se corta en los tiempos fuertes reales de la canción (detectados con librosa, `tools/duel-song/track.py` y `fit.py`) y cada trozo se reproduce ajustado a sus beats (`audio.sung` y `audio.loop` de cada estrofa, en segundos; casi siempre menos de un 1 % más rápido o más lento). Un beat del juego son dos negras, así que el tiempo fuerte de cada compás cae cada 1,5 beats: **las notas y los golpes caen en el tiempo fuerte** (y, si no cabe, en la negra libre más cercana), y el minueto da un paso por compás (`every: 1.5`).
    - **Más rápida en cada vuelta sin cambiar el tono:** la segunda vuelta va al 110 % y la tercera al 125 % (estiradas con Rubber Band): 93,6 → 103,4 → 117,1 bpm del juego (un beat del juego son dos negras del vals).
    - **La música nunca se para entre vueltas:** al vaciarse la cuerda (salvo en la última), la canción sigue hasta el siguiente beat y ahí entra la vuelta siguiente con su "Click! Click! Wind me up again!" (un fundido de 0,2 s). Solo al final del duelo se frena como una caja de música sin cuerda. Bajo la tapa cerrada (hush) suena algo apagada, pero no baja casi de volumen.
    - **Volumen:** la canción suena un 25 % más fuerte y los efectos a un cuarto mientras dura el duelo (se restauran al salir).
    - **El principio y el final:** antes de la primera vuelta suena su entrada hablada ("Oh! The lid... the light... a visitor? How rude!"). Cada vuelta nueva empieza con su "Click! Click! Wind me up again!". Al ganar, la música se frena y se apaga como una caja de música sin cuerda y canta su despedida ("I'm... winding... down... Thank you.") antes de hablar. Bajo la tapa cerrada (hush) la canción suena apagada.
    - **Sin los archivos** (o si no cargan) suena el vals de caja de música generado por código, con las mismas estrofas y estribillos.
    - **La letra en pantalla**, como en el tren: la línea que canta, con la pelotita saltando de palabra en palabra y las palabras gritadas más grandes (`lyrics` de cada estrofa, en beats desde su inicio, alineadas con la voz por Whisper: `tools/duel-song/lyrics.py`). Sus labios siguen las palabras. En un estribillo (sin voz) sale en su lugar *♫ REFRAIN ♫ send her notes back (C) to wind her down to the notch: then the song goes on*.
    - **La canción nunca se corta a medias:** dentro de una estrofa su cuerda no baja más que el umbral de esa estrofa (una muesca en la barra marca dónde se para); solo en la última puede llegar a 0. Antes, quien le quitaba cuerda muy deprisa acababa la vuelta en mitad de una estrofa y la música se frenaba de golpe.
    - **El comprobador** da error si un estribillo no tiene nada que devolver (se repetiría para siempre: pasaba en "Fifty years of dust and moths") y avisa si quita menos de 0,08 por vuelta.
    - **El comprobador** exige que un estribillo siga siendo justo cuando vuelve: por ejemplo, si baja los cojines, tiene que volver a subirlos antes del siguiente barrido de tul.
  - **Las notas (parry):** notitas vivas dibujadas a tinta (negras con borde blanco, con ojos de porción de tarta y una sonrisa; la dorada, blanca), que salen de su mano, del peine o de su reflejo y vuelan 2 beats en arco con un halo blanco, cabeceando hacia donde van y estirándose en cada beat (sin girar sobre sí mismas). Apuntan al sitio donde Tick pisa (no al Tick que salta, para que no le sigan por el aire); un anillo se cierra y le alcanza justo en el beat, y suena un "tic" un beat antes.
    - **C en ese momento:** la nota vuelve a su cabeza y le quita cuerda, con chispas y una micro-pausa al acertar.
    - **Ventanas:** PERFECT (±58 ms), GOOD (±105 ms) y OK (±152 ms, la mitad de daño) en normal.
    - **Alcance:** vale si la nota está a menos de 150 px del cuerpo de Tick, donde está en ese momento o donde va a caer.
    - **Recuperación:** tras devolver una nota, 0,1 s. Pulsar un poco pronto para una nota que ya viene (hasta 0,26 s antes de su ventana) no castiga: sale "early" y se puede volver a pulsar. Golpear al aire ("MISS") cuesta el combo y 0,25 s. Machacar C (3 golpes al aire en 1,5 s) le marea 0,9 s ("DIZZY!").
    - **Cuándo hace daño:** se decide justo en el beat en que llega, según si toca el cuerpo de Tick en ese instante (lo que ve el jugador). Después se queda brillando el resto de la ventana por si aún la devuelves.
    - **Notas doradas** (`"gold": true`), con una estrella blanca girando alrededor: devueltas con GOOD o mejor, Tick recupera un golpe (o, si no le habían dado, hacen el doble de daño). Hay dos por vuelta, siempre en la parte cantada (nunca en un estribillo, para que atascarse no dé más curas).
    - **Notas altas** (`high`), con una línea de puntos y una flecha: pasan 190 px por encima del suelo. Solo se devuelven desde un cojín o en el aire; si se escapan, ella recupera un poco de cuerda.
    - **Apartarse en el último medio beat:** la nota se rompe en el suelo, pero ella recoge la melodía y recupera un poco de cuerda. No se le puede ganar esquivando.
  - **Los ataques:**
    - **Tocarla hace daño** (el tutú y las piernas; por encima de su cabeza se puede pasar).
    - **bourree (la caza):** avanza saltando de puntillas hacia Tick, un salto de hasta 100 px en la primera mitad de cada beat (`count` saltos), con flechas en el suelo que marcan hacia dónde va. Va más rápido que Tick: hay que saltar por encima de ella justo cuando aterriza (la voltereta ayuda) o subirse donde no llegue.
    - **twirl:** su tutú barre el suelo en el beat; hay que estar en el aire o en un cojín.
    - **sweep:** el tul cubre todo el suelo durante varios beats (cada beat hace daño). La única salida es subirse a un cojín, que antes ha subido sobre su muelle.
    - **dash:** cruza el suelo girando en 2 beats; hay que saltarla. Solo hace daño hacia delante (no a quien queda detrás al arrancar), nunca termina junto a un cojín y, si fuera a pararse encima de Tick, se para antes.
    - **pins (el cilindro):** el cilindro de latón de la caja, con todas sus púas, se suelta y cruza el suelo rodando a botes de pared a pared en 4 beats: aterriza en cada beat con un *THUMP!*, polvo y la pantalla temblando. La pantalla tiembla poco (no molesta). Antes traquetea en su pared y unas flechas en el suelo marcan por dónde vendrá. Hay que saltarlo (o estar en un cojín subido o en la plataforma giratoria). Sustituye a la ola de púas, que no se entendía como ataque.
    - **kicks:** fouettés; en cada beat su pierna barre el suelo a 300 px a su alrededor.
    - **moths:** polillas que salen de la tapa, una por beat; se espantan con C (cada una le quita un poco de cuerda: salen de sus costuras) o se esquivan.
    - **bouquets:** ramos que caen donde está Tick (apuntan un beat antes); hay que apartarse.
    - **minuet:** llamada y respuesta. Ella baila tres pasos (C, C, Z: teclas dibujadas junto a su cabeza, con "HER STEPS" y "step / step / turn" debajo, que se encienden en su beat) y después Tick los repite sobre su cabeza ("YOU!"), con un anillo que se cierra sobre la tecla que toca. Arriba lo explica: *MINUET! watch her three steps... then copy them* y *YOUR TURN! copy her steps on the beat: C C Z (jump)*. Cada paso a tiempo le quita tanta cuerda como una nota devuelta, y los tres seguidos dan un extra (*BRAVO!*); un paso que se escapa avisa al momento (*missed C!*). Mientras dura (de un beat antes de su primer paso al último de Tick) no hay ningún otro ataque: antes una nota o un giro caían justo en un paso y era imposible hacerlo bien. `every` separa los pasos (por defecto 1 beat; 2 para seguir el "STEP and STEP and TURN! Now you!" de la canción).
    - **move:** un grand jeté a otro sitio del escenario; nunca aterriza a menos de 240 px de Tick.
    - **hush:** la tapa se cierra y todo queda a oscuras.
    - **cushions:** los cojines suben o bajan sobre sus muelles.
    - **mirror:** su reflejo es **de cristal**: brillos que le pasan por encima en vez del óvalo de antes. Cada nota suya que le devuelves lo **agrieta** (*CRACK!*), y arriba se cuentan las grietas (0/3). A la tercera **se hace añicos** (*SHATTERED!*, cristales volando): un golpe grande a su cuerda, una frase suya ("My mirror! You BROKE my mirror!") y el espejo de la tapa queda roto, con sus grietas, hasta la siguiente vuelta: ya no saca su reflejo y sus notas "del espejo" salen del peine.
      Antes: su reflejo sale del espejo de la tapa (`"out": true`) o vuelve a él (`"out": false`). Sale de espaldas, como se ve en el espejo, se desliza por la tapa, se da la vuelta a medio camino (un giro de papel) y baja flotando hasta el suelo, al otro lado del escenario. Fuera del espejo es una bailarina normal (no invertida), semitransparente y rodeada por un marco ovalado de espejo para distinguirla de la de verdad. Allí hace lo mismo que ella: gira el tutú a la vez y lanza las notas "del espejo" desde su mano, y esas notas vuelven a él. Sale en la tercera vuelta y vuelve al cristal cuando se cierra la tapa.
  - **Qué vale como "abajo":** el giro del tutú, el barrido, el giro por el suelo y los fouettés alcanzan el suelo, la plataforma giratoria y los cojines bajados; solo libran un cojín subido o el aire. Las púas solo están en el suelo.
  - **La plataforma giratoria** es otra plataforma: Tick puede subirse. Cuando gira, lo arrastra (el borde de delante va de derecha a izquierda): despacio cuando ella baila encima y durante el minueto, y muy deprisa en una pirueta, que lo tira abajo.
    - **Paso a dos:** si Tick baila el minueto a su lado encima de la plataforma, cada paso le quita más cuerda (PAS DE DEUX!). La primera vez sale un aviso arriba.
  - **Sus frases:** una tarjeta sobre su cabeza, con los labios moviéndose. Se burla cuando le das o cuando golpeas al aire, se pone nerviosa cuando le devuelves notas o le queda poca cuerda, presenta cada vuelta de llave, habla al sacar o guardar su reflejo, se sorprende con el primer paso a dos y, al final, dice "...You stayed." y "Nobody ever stayed to watch before." Las frases están en `LINES`, en `DuelScene.ts`.
  - **Los cojines:** la plataforma no se mueve bajo los pies (solo el dibujo baila) y, si sube o baja, lleva a Tick encima. Son necesarios para los barridos y las notas altas.
  - **Rendimiento:** las mangueras (brazos y piernas) se dibujan como un trazo continuo con tapas redondas, y los contornos sin un círculo en cada vértice (`src/rig/Ink.ts`). Antes cada brazo estampaba cientos de círculos en cada fotograma y el duelo, con la bailarina y su reflejo, bajaba a unos 5 fps.
  - **Dash de Tick (SHIFT):** un impulso rápido con estela, uno en el suelo y uno por salto en el aire, con invulnerabilidad mientras dura (170 ms) y 0,45 s de recarga.
  - **Tarjetas la primera vez:** la primera vez que aparece algo nuevo (las notas, la nota dorada, la nota alta, el barrido, el minueto, las polillas, el reflejo), el juego y la canción se paran (el AudioContext se suspende, y con él el reloj del duelo) y sale una tarjeta que lo explica; se sigue con Z o ENTER (tras 0,6 s, para que no se salte sin leer). Se guardan en `localStorage` (`timesend.duelTips`): no vuelven a salir. Los pilotos automáticos las tienen ya leídas.
  - **Indicaciones:** las teclas salen abajo al principio y tras caer. Arriba se explica lo que toca (el minueto, el reflejo que sale del espejo: *it throws notes too: send them back (C) to it*).
  - **Voltereta de Tick:** en el duelo (y en la vista previa de la caja) el segundo salto en el aire es una voltereta hacia delante, como las de los dibujos: se encoge abrazándose las rodillas (puños en las espinillas y ojos apretados), da una vuelta entera hecho una bola, rápido en el centro de la vuelta y con una estela, y se abre estirando las piernas para aterrizar. Sube un poco, cae más despacio y dura más en el aire. Durante la voltereta también se pueden devolver notas. Se dibuja a 24 fotogramas por segundo.
  - **Vidas:** 3 en normal y 2 en difícil (`duelLives` en `difficulty.json`), cada una con 3 golpes.
    - Perder una vida repite la vuelta de llave en la que estabas (*WIND IT BACK!*); perder la última reinicia el duelo desde la primera vuelta, con todas las vidas.
    - Las vidas que quedan se ven como relojitos junto a la barra, y la tarjeta muestra cuánta cuerda le quitaste en total.
    - Las únicas curas son las notas doradas (al empezar una vuelta ya no se recupera un golpe).
  - **Coreografías densas:** cada sección superpone ataques (girar y devolver en el mismo beat, notas mientras barre el suelo, la caza con notas volando, ella y su reflejo lanzando a la vez); cada vuelta es más densa y rápida que la anterior.
  - **Fases = vueltas de la llave:** cuando se acaba la cuerda, se da cuerda ("Click! Click! Wind me up again!") y el vals acelera: 93,6 → 103,4 → 117,1 bpm.
  - **Final:** la melodía se frena hasta pararse, ella hace la última reverencia y habla, y sale la tarjeta *THAT'S ALL, FOLKS!* con el rango (S sin golpes y un combo de 15 o más; A sin golpes; B con un golpe; C el resto, o si repetiste alguna vuelta), los golpes, las notas devueltas, el mejor combo y el objeto encontrado. ENTER vuelve al Bijou (o al escenario de pruebas). Si pierdes, "THE END?" y ENTER repite la vuelta. Esc dos veces sale de la caja. F2 quita y pone las vidas.
  - **Guardado:** al ganar se apunta el nivel con su rango, ella queda liberada (cuenta para el reloj y el órgano) y su objeto perdido va a la partida. Al entrar se guarda por dónde ibas, así que CONTINUAR vuelve a la caja.
  - **Probado** con los pilotos automáticos de `tools/playtest/duel.cjs` (§11.8), tras hacerla implacable:
    - **torpe** (±70 ms, 15 % de fallos): muere en la primera vuelta, con un 7 % y un 15 % del combate hecho (2 semillas);
    - **humano** (±35 ms, 5 %): muere en la segunda vuelta (47 %) y en la tercera (72 %);
    - **perfecto:** pasa la primera y la segunda vuelta sin golpes. La tercera, jugada sola, la gana con 2 golpes de la caza: el piloto aún salta tarde por encima de ella.
    - También el recorrido completo desde el Bijou: abrir la caja, el duelo, la tarjeta final, el final en la sala y el guardado.

**3. Mister Too-Late (las oportunidades perdidas).**
- **Concepto:** un reloj de estación con gorra de jefe de estación y farol, que va siempre **un minuto tarde** (sus agujas están atascadas un minuto por detrás). Hace décadas dudó en el andén y perdió el tren: el tren que se llevaba a alguien, o su gran oportunidad. Desde entonces vive en el andén vacío y colecciona oportunidades perdidas en tarros: billetes sin usar, cartas sin abrir, anillos que nunca entregó. Ahora se asegura de que todo el mundo pierda el suyo.
- **Mecánica (nivel *Last Call*):** las oportunidades aparecen un solo beat, exactamente en el beat (una puerta de vagón que se abre, un billete dorado que vuela, una escalerilla). Cogerlas le hace daño. Las que pierdes, él las mete en un tarro y **no vuelven en esa partida**, así que el final es más difícil cuantas más pierdes. La letra anuncia cada oportunidad (*"Last call for…"*), pero solo una vez.
- **Momento estrella:** llega el último tren de la noche. Él vuelve a dudar, y esta vez Tick tiene que saltar con él al vagón en el beat exacto. Si lo consigue, Mister Too-Late por fin sube y se va: su final.

**4. Grandfather Pendulum (envejecer).** Un reloj de pie, viejo y cansado: el abuelo de Tick. Su canción **se ralentiza** a lo largo del combate, un reto real de ritmo cambiante. Ataca con campanadas que caen en las horas. *Momento estrella:* da las doce: doce campanadas, doce peligros.

**5. The Hourglass Sisters (estar separados).** Dos hermanas encerradas en un reloj de arena, una arriba y otra abajo: nunca coinciden en la misma mitad. En cada fase el reloj **se da la vuelta** y la gravedad se invierte. *Momento estrella:* la arena se detiene y por fin se encuentran en el centro.

**6. The Lighthouse Keeper (esperar a alguien) — siguiente jefe.** 💡 ficha en preparación
- **Concepto:** un farero viejo vive en lo alto de su faro y le canta. **El faro también es un personaje**: tiene ojos (las ventanas redondas), boca (la puerta) y personalidad, y le contesta con la sirena de niebla (*BOOOM*). Los dos se quedaron esperando un barco: ella se fue en él, le gritó desde la pasarela *"Come aboard!"* y él dijo *"mañana"*. Desde entonces la luz no se ha apagado nunca. Pasan barcos a lo lejos, pero nunca es el suyo.
- **Temas:** la espera, el paso del tiempo y la oportunidad perdida; la recompensa es la valentía.
- **Nivel *Tower* (escalada vertical), en sepia de 1930.** Subir el faro es subir por los años:
  - **Fase 1, por dentro:** escalera de caracol. Los pisos de abajo, recién pintados y en orden (la juventud); cada piso más viejo: polvo, telarañas, fotos descoloridas, calendarios amontonados, cartas en botellas.
  - **Fase 2, por fuera, en la tormenta:** se escala la fachada, que es su cara (pasas junto a sus ojos y su boca, y el faro reacciona). Arriba, grietas, óxido y ladrillos sueltos (la vejez).
  - **Fase 3, dentro de la cúpula:** la lente gigante girando y el farero a su lado (ver *La pelea final*).
- **Duración:** unos **3 minutos de subida** (≈ 60 compases de la saloma) y **2-3 minutos de pelea** arriba.
- **La subida, más larga y laberíntica** (escalada vertical con caminos que se cruzan; nunca hace falta volver atrás, porque la marea no lo permite):
  - **Fase 1, por dentro (≈ 90 s, unos 8 pisos):** la escalera de caracol se parte en dos (izquierda y derecha) y se vuelve a juntar; trampillas, una escalerilla de mano, el montacargas de poleas que sube y baja al compás, cuerdas, tablones que se hunden en el beat. **Salas escondidas** a los lados (el dormitorio del farero, el cuarto de mapas, la despensa, el cuarto de la radio) con las botellas con cartas y caminos cortos más difíciles.
  - **Fase 2, por fuera en la tormenta (≈ 90 s):** se sale por una ventana; asideros, cornisas, escaleras de hierro, contraventanas que se abren y cierran con el viento al ritmo, tramos donde hay que volver a entrar por una ventana y salir por otra más arriba (el camino seguro por dentro, más lento, frente al valiente por fuera).
  - **Rellanos de descanso** cada cierto tramo: la cámara se fija, la marea retrocede un poco y la canción pasa a la siguiente estrofa.
- **Enemigos y peligros de la subida** (todos al compás):
  - **cangrejos** que avanzan de lado por los escalones en el beat;
  - **barriles** que ruedan escaleras abajo (lanzados desde arriba por el farero en las estrofas que lo cantan);
  - **gaviotas** que caen en picado (por fuera);
  - **hojas de calendario** que vuelan como cuchillas (el tiempo que pasa) por los pisos viejos;
  - **medusas** flotando en los pisos inundados cuando la marea entra;
  - **gotas de aceite ardiendo** que caen de la lámpara en los pisos de arriba;
  - **olas** que revientan por las ventanas, **la sirena** que empuja, **relámpagos** que lo iluminan todo un instante, **niebla** que tapa plataformas (hay que saltar confiando en el ritmo).
  - **Seres mitológicos del mar** (los grandes momentos de la subida, anunciados por la letra):
    - **el kraken:** sus tentáculos entran por las ventanas y barren un piso entero en el beat (aviso: burbujas y la sombra de la ventosa); por fuera, uno enorme se enrosca en la torre y hay que saltar entre sus anillos;
    - **las sirenas:** cantan desde las rocas por las ventanas y su canto empuja a Tick hacia ellas (hay que resistir moviéndose a contratiempo);
    - **la serpiente marina:** su lomo asoma en arcos por la marea; sus jorobas son plataformas un beat y peligro el siguiente;
    - **el ojo del leviatán:** un ojo gigante que mira por una ventana; donde mira, la luz se apaga;
    - **el barco fantasma** en la niebla: aparece como un barco más en el horizonte (*"Ship ahoy!... no, it's not her"*) y dispara su cañón al compás.
- **Estado:** nivel jugable con arte provisional (los bocetos) y una saloma provisional hecha por el juego, en `src/scenes/TowerScene.ts` (`?tower=lighthouse` o el escenario de pruebas → *THE LIGHTHOUSE*):
  - **Subida por dentro, 14 pisos** (`FLOORS`): 4 jóvenes, 5 maduros y 5 viejos. Escaleras en zigzag, dos caminos en algunos pisos, el montacargas (sube y baja un piso al compás: 2 beats subiendo, 1 arriba, 2 bajando, 1 abajo; lleva a Tick), una trampilla (abierta 2 beats, cerrada 2), tablones que se hunden un beat después de pisarlos (vuelven a los 4), botellas con cartas en nichos laterales.
  - **Por fuera, 40 filas** de cornisas, anillas y contraventanas (abiertas 2 beats, cerradas 2), un rellano de descanso a mitad (fila 20) y una anilla lejana con la tercera botella (fila 26, el camino valiente).
  - **Enemigos:** cangrejos (un salto de 50 px por beat), barriles (uno cada 4 beats; se ven caer un beat antes), hojas de calendario (cada 2 beats, alternando altura), medusas (suben y bajan cada 2 beats), aceite ardiendo (sombra 2 beats antes), el brazo del kraken (al entrar en su piso: 2 beats de aviso, barre a ras de suelo, vuelve cada 12 beats si te quedas), las sirenas (8 de cada 16 beats empujan a Tick hacia su ventana), el ojo del leviatán (cada 4 beats su mirada cae donde estaba Tick un beat y medio antes), gaviotas (anillo de aviso y picado), el barco fantasma (destello y cañonazo a la altura de Tick) y el brazo grande del kraken por fuera.
  - **La marea:** sube en cada compás, crecida avisada cada 16 beats (*MIND THE TIDE!*), más rápida si llevas 8 beats sin subir, nunca a más de una pantalla por debajo, y retrocede en los rellanos de descanso.
  - **Arte de los enemigos dibujado** (no por código): cangrejo (andando y saltando), barril con cara de miedo, hoja de calendario con cara, medusa, gota de aceite ardiendo, gaviota, tentáculo del kraken (estirado según lo que alcanza), sirena en su roca, el ojo en el ojo de buey, el barco fantasma y la bala de cañón, la botella, la lámpara y el farol: hojas generadas con Magnific en el estilo de los bocetos y recortadas con `tools/art/cut_sprite.py` (quita el fondo desde los bordes, así los rellenos claros de dentro del dibujo no se vuelven transparentes, y se queda con la figura principal). Se animan al compás: el cangrejo cambia de pose al saltar y se aplasta al caer, el barril rueda con un bote en cada beat, la hoja aletea, la medusa se contrae al subir, la sirena se mece mientras canta.
  - **Puntos de control** en los rellanos de descanso (y la cúpula): al caer (3 golpes o la marea) se vuelve al último, con los golpes recuperados.
  - **La cúpula:** sala redonda de cristal con la lámpara y el farero a su lado. Los haces de luz salen de la lente hacia Tick (2 beats de viaje, un anillo que se cierra); con C en su beat vuelven a la lámpara y la encienden (PERFECT 1,2 %, GOOD 0,9 %, OK 0,5 %: unos 2 minutos de pelea jugando perfecto). Él lanza su farol (diana en el suelo), la sirena de niebla (aviso en el suelo; hay que estar en el aire en su beat) y barriles; más a menudo según se llena la lámpara (tres fases). Encendida del todo: *LIGHT IT UP!* y el final.
- **Piloto automático** (`tools/playtest/tower.cjs`): sube planeando saltos entre las plataformas que lee de la escena (una búsqueda de lo que alcanza un salto o un salto con voltereta; espera a que las contraventanas estén abiertas), y en la cúpula devuelve los haces en su beat y salta la sirena y los barriles. `--god` (los golpes no cuentan, para grabar el nivel entero), `--record DIR --fps 15` (fotogramas) y `tools/clip/make_tower_clip.py` hace el vídeo con la saloma provisional. Encontró que el suelo de la cúpula era sólido por debajo (no se podía entrar; ahora se atraviesa desde abajo). **Medido:** jugando perfecto, la subida dura unos 54 s y la pelea unos 160 s. Agente de dificultad (variante humana: reacción 150–250 ms, ±60 ms, 6 % de fallos): la subida sin golpes dura 1,5–2 min y, la primera vez, 5–10 min con muertes; la marea pone un techo de unos 4 min.
- **Ajustes tras la revisión de los agentes:** los descansos cuentan al pasar por encima (antes se podían saltar sin enterarse); un segundo descanso en la fachada (fila 30); la marea entiende que trepas también tras una caída (90 px de subida); barriles y páginas avisan 2 beats; barcos fuera de las filas de gaviota; cúpula a compás (haces cada 2, 4/3 y 1 beats, y cada fase empieza en beat entero), ventana de parry más estrecha (±105 ms), ganancias 0,008/0,006/0,0035, un haz no devuelto daña a 160 px (hay que devolverlo, no basta apartarse) y al morir se pierde una etapa de la lámpara. Visual: Tick siempre delante del farero, enemigos y avisos bajo Tick, el farero se aplasta en el beat, mira a Tick y se inclina al lanzar; cámara de la cúpula con el suelo al 80 %; costura blanca de `facadeOld.png` recortada. Pendiente de dibujar: farero como marioneta (cabeza grande, manos, poses), y los avisos que aún son líneas y círculos (parry, haz, sirena, diana del farol, cañonazo, burbujas del tentáculo, mirada del ojo, canto de las sirenas), la sala de cristal y la barra de la lámpara.
- **Pasada de arte "nivel Cuphead"** (el usuario: "parece un prototipo, no un videojuego"): todo pintado a mano (acuarela y gouache con tinta, como los fondos de los dibujos de 1930), pasado a sepia puro con la misma rampa de color. Hojas en `art/lighthouse/sheets/20–32`, recortes con `tools/art/cut_sheet.py art/lighthouse/specs/*.json` (varias piezas por hoja, `all` = todas las formas de la caja, `holes` = vacía los huecos cerrados) y fondos con `tools/art/tone_bg.py`; todo va a `public/art/lighthouse/`.
  - **Cúpula:** sala de la lámpara pintada (cristales con tormenta, latón, barandilla), la gran lente pintada en su pie de engranajes con su brillo (que crece con la luz devuelta y barre la sala a partir de media lámpara) y dos pasarelas de latón colgadas de cadenas. Cámara fija con el suelo a 640 px. **Sin barra de vida** (como en Cuphead: la lámpara es la barra).
  - **El farero es una marioneta grande** (≈ 430 px, más de media pantalla): cabeza enorme con 8 caras (tranquila, habla, parpadea, canta, llora, se enfada, dolorido, emocionado al final), abrigo, botas sobre piernas de goma que dan pasos al compás al caminar, brazos de goma con guantes, farol en la mano y sirena de niebla. Poses por ataque, con anticipación y remate: echa el farol atrás y lo lanza, se lleva la sirena a la boca y sopla, empuja los barriles, levanta las manos cuando la luz le da en la lámpara. Se aplasta en cada beat y la cabeza va con retraso (follow-through).
  - **Efectos dibujados** (hoja de efectos): el haz es un sol de tinta que gira con su estela; un aro de pincel se cierra donde golpeará; destello y estallido al devolverlo y al llegar a la lámpara; el farol con su diana de pincel, fogonazo y humo; la sirena de niebla echa ondas y levanta polvo del suelo; polvo al aterrizar y al saltar; burbujas y salpicón antes del tentáculo; notas que flotan desde las sirenas; cono de luz del ojo; humo y fogonazo en el cañón del barco; brillo en las botellas.
  - **Subida:** paredes pintadas por época (joven, envejecida, en ruinas), cada piso un trozo distinto y en espejo alternado; tablones, escalones con escuadra (rotos arriba), montacargas de rejilla con cadenas, anillas, repisas y contraventanas pintadas; fuera, el cielo de tormenta pintado detrás de la fachada y lluvia que cae de verdad. HUD mínimo abajo a la izquierda (HP y cartas encontradas), fuera la línea de "PROTOTYPE" (los controles salen en el cartel del principio), carteles sobre una sombra suave para leerse en cualquier fondo, y cartel final oscurecido con un sol de luz girando.
  - Enemigos de la subida repintados en el mismo estilo (hojas 33–34: cangrejos, barril, página, medusa, aceite, gaviota, tentáculo, sirena, ojo, barco, bala y botella; mismos nombres, se cargan de `public/art/lighthouse/` en vez de los bocetos) y fachada exterior pintada (hojas 35–36, cada tile es la pintura y su espejo, sin costuras); las repisas de fuera son escalones de madera con escuadra.
- **Segunda ronda tras el feedback** ("el viejo tiene 2 reacciones", "un barco en mitad del aire", "es una simple plataforma", "la marea parece de broma"):
  - **Cara viva del farero:** cabeza pintada sin ojos ni boca (`kHeadBlank`, hoja 37, cejas y boca borradas con inpaint) y encima el mismo rig de cara que el jefe del tren (`FaceRig`: párpados, ojos que siguen a Tick, pupilas, boca que canta al beat y habla), con las cejas blancas pintadas como sprites que suben, bajan y se inclinan con el rig. Nueva opción `brows: false` en `FaceStyle`. Sin colmillos. Parpadea. Gestos que se funden: tierno, preocupado (lámpara alta), canta (diva), rabia al preparar ataques, asombro al saltar o recibir, pánico al cambiar de etapa, sonrisa al final.
  - **Se mueve mucho más:** 14 poses (camina, prepara, lanza, sopla, empuja, recibe, tambalea, se agacha, salta, aterriza, escarba, corre, celebra) con piernas que corren, brazos que bracean y estrellas al recibir. Ataques nuevos: **pisotón** (se agacha un beat, salta y cae en el beat: onda por el suelo, salta o súbete a una pasarela) y **embestida** (escarba dos beats y cruza la sala corriendo: súbete a una pasarela). Al cambiar de etapa se tambalea, grita y da 4 beats de respiro. Secuencias por etapa en `attackKind()`.
  - **Barcos de verdad:** el barco fantasma está en el horizonte del cielo pintado (fijo en pantalla, pequeño por la distancia, se mece); dispara con fogonazo y humo y la bala sube en arco y crece hasta cruzar la altura de Tick.
  - **Mecánicas nuevas en la subida:** **escalones abatibles** al compás (pisos 4, 11 y 13: los tablones se pliegan dos beats y vuelven, por parejas alternas, tiemblan antes), **pisos a oscuras** (9 y 13: solo se ve alrededor de Tick y un relámpago en cada parte fuerte muestra todo; las medusas brillan) y **ráfagas de viento** fuera (desde la fila 6, en la segunda mitad de cada compás: un beat de aviso con papeles volando y la lluvia inclinada, dos beats que empujan, alternando el lado).
  - **El mar:** dos capas de agua pintada cortadas por una línea de olas que rueda al compás, espuma de tinta continua en cada cresta, salpicones en cada beat (más con la marejada), barril, botella y página flotando con la ola, rayos de luz bajo el agua y **dos ojos que vigilan desde el fondo** siguiendo a Tick. La marejada levanta las olas.
  - El piloto automático sabe usar los escalones abatibles y subirse a una pasarela ante la embestida; gana en modo invencible (cúpula en ≈ 60 s, partida ≈ 220 s).
  - **Revisión de los agentes (ronda 2) aplicada:** la sirena de niebla en la boca y los dos puños sujetándola delante de la barba; cada guante en su lado (antes una mano salía del revés); las manos delante del cuerpo se dibujan sobre la barba; el farol bajo el puño al prepararlo; boca más estrecha y un poco más alta; pisos a oscuras de verdad (círculo visible ≈ 160–300 px); tablones abatibles que se pliegan al instante y suben justo antes de ser sólidos; barco más brumoso y asentado en el horizonte; los rayos salen de la lente por detrás de su cabeza; planta baja con suelo de tablones y cimientos, el muro grueso de la torre pintado a ambos lados toda la subida y una cornisa de piedra donde acaba el interior; el mar más claro, sin borde duro, con espuma que engorda en las crestas, se rompe en huecos y suelta salpicaduras; las olas del fondo se mueven.
  - **Todo al compás (la música es lo central):** el mar rueda en beats (un rodillo grande cada dos compases y un golpe en cada beat), los restos flotantes y el parpadeo de los ojos del fondo también; la embestida dura exactamente dos beats; la bala de cañón cruza el centro en su beat y golpea donde está de verdad (antes golpeaba en el beat y se dibujaba llegando después); al cambiar de etapa lo que estaba en cola se retrasa 2 beats (nunca un pisotón o embestida sin aviso).
  - **Dificultad:** el rayo se devuelve desde 200 px si pulsas C a tiempo, y el fallo se juzga donde estaba Tick en el beat (< 150 px); con eso la cúpula era fácil, así que los ataques son más seguidos (cada 6/5/3 beats, embestida +5), el farol te sigue hasta medio beat antes y en la etapa 3 hay más faroles; el viento avisa dos beats. El piloto perfecto gana sin modo invencible (subida ≈ 70 s, ≈ 8 muertes por enemigos que no esquiva) y con él la cúpula dura ≈ 2 min.
  - **Final:** al encender la lámpara se acaban los ataques, una vela sube por el horizonte en el cristal de la derecha con su farol contestando en cada beat, el haz de la lámpara la alcanza y el farero se gira a saludarla con la cara emocionada ("There... a sail. She's answering."); dos compases después, el cartel con las cartas encontradas y la última que leíste.
  - **Ronda 3 del farero** ("cabeza gigante y muy pocas expresiones"): la cara por código se sustituye por **18 caras pintadas** (hojas 38–40, todas encuadradas igual: `cut_sheet.py` con `cell` conserva la celda entera para que coincidan al cambiar): cantar A/O/E, tararear, hablar, suspirar, gritar, apretar los dientes, aterrorizado, sollozo, mareado, decidido, tranquilo, parpadeo, mirada de reojo, esperanza, risa amarga y sorpresa. `keeperHead()` las elige por pose y las cambia en el beat como fotogramas: canta un compás de cada dos (una vocal en cada beat que cierra en "Mmm" a contratiempo), mueve la boca al hablar, parpadea, ríe amargamente cuando te da, mira de reojo si estás lejos y está más triste cuanto más luz tiene la lámpara. **Proporciones:** la cabeza pasa de ≈ 330 a 214 px y el abrigo crece (236 × 262), con los brazos colgando a los costados en reposo y la sirena de niebla más pequeña en la boca.
  - **Transiciones de cara fluidas:** nunca un corte; la cara nueva se funde sobre la anterior (que sigue opaca debajo, sin transparencias): 0,06 s entre formas de boca, 0,045 s en el parpadeo y 0,1 s en un cambio de emoción, que además lleva un pequeño estirón y asentado de dibujo animado (0,28 s). Una emoción se mantiene al menos 0,3 s (0,08 s si la fuerza un ataque) para que las caras no parpadeen.
- **Subida rehecha al son de la canción** ("no coincide nada con la música"):
  - **La canción es el mapa** (`src/scenes/towerSong.ts`): 11 estrofas, una por tramo (6 dentro, 5 en la fachada). Cada estrofa suena mientras subes su tramo; su pausa instrumental se repite en bucle mientras sigues por debajo del rellano; al llegar arriba entra la siguiente en el siguiente compás (o enseguida, sin pausa, si ya ibas por delante). Interludios: la tormenta (dos "BOOOM" entre las partes) y "la cima" antes de la cúpula. La letra sale con la pelota que bota (`LyricsUI`, fija en pantalla) y una voz provisional canta cada palabra en re menor.
  - **Sucesos en las palabras** (como en el tren): los tablones se pliegan en "fold"/"fall", relámpagos en "out"/"dark"/"thunder", la sirena de niebla contesta en "aboard"/"tomorrow" (toda la torre tiembla: estar en el aire), ráfagas en "gale"/"howling"/"down", el cañón en "firing", gaviotas en "gulls"/"crying", la marea en "tide"/"drag"/"rising"/"tomb", el kraken en "beneath"/"foam"; y en cada pausa, el suceso de su estrofa. Se planean ≥ 6 beats antes para que todos tengan su aviso.
  - **Doble de larga y cada vez más dura:** 30 pisos dentro (6 tramos de 5) y 90 filas de fachada (5 tramos de 18), con más enemigos cuanto más alto; el rellano de cada tramo es el control de paso. Piloto perfecto: ≈ 115 s hasta la cúpula (antes 58).
  - **La música se aclara al subir:** abajo suena apagada y con eco (`AudioEngine.setDark` + un eco nuevo, `setEcho`), arriba limpia.
  - **Ritmo en las manos:** salto en el beat = 22 % más alto (destello y sonido); **escaleras de mano** que se suben un peldaño por beat (↑ a tiempo sube dos, a destiempo resbalas uno); **tablones de luz** que existen dos beats sí y dos no, brillando al llegar el haz; **campanas de barco** colgadas: caer en una en el beat toca una nota de su melodía y te lanza muy alto; la **sirena de niebla** que le contesta.
  - **La cúpula empieza con el farero dormido en su mecedora** en el rincón, meciéndose al compás; a los dos compases despierta y se levanta de golpe, y la mecedora sale volando (ahora en la galería, por encima de la barandilla, al mar).
  - Arte nuevo (hoja 41): campana, escalera, el farero en su mecedora, la mecedora vacía y el tablón de luz.
- **TikTok:** `tools/playtest/chase.cjs --record DIR --cam '[[s,zoom,"face"|"tick"|"mid"],...]'` graba un clip del tren con una cámara de director que hace zoom dentro del juego (nítido) y `tools/clip/make_chase_clip.py DIR out.mp4 --title title.png` lo monta en vertical 1080x1920 con la canción en su segundo exacto. Clips en `art/clips/tiktok/`.
- **La canción real** (*Keep the Light On, Old Girl*, 5:54, 6/8 a ≈ 101,5 pulsos): `public/audio/lighthouse/song.mp3` y su instrumental `inst.mp3` (separado con UVR, sin voz comprobado con whisper). `tools/duel-song/tower_plan.py` la corta en `public/data/lighthouse-song.json`: intro hablada (54 beats), las 11 estrofas de la subida (desde el beat de su primera palabra hasta el de la siguiente, con su hueco instrumental; los tiempos de cada palabra de NUESTRA letra, emparejados con lo que oye whisper), el interludio de la tormenta (19 beats, los dos BOOOM), la cúpula (desde "Up here... the top" hasta el final, 188 beats) y el final ("They're a sail..."). En el juego cada pieza suena a la velocidad que pone sus beats sobre los del juego (las secciones de Suno van entre 100 y 102); las pausas que se repiten son los últimos 8 beats de cada estrofa en el instrumental; la letra y los sucesos caen donde él canta de verdad; si llegas a la cúpula antes que la canción, la música de la cúpula entra en el siguiente beat; al ganar suena el final de la canción. Mientras no cargan los archivos, suena la banda provisional.
- **La galería: el combate final, rehecho** (la cúpula de dentro y sus rayos eran un calco de Miss Pirouette):
  - **Dónde:** al coronar la fachada, Tick sale al balcón de hierro que rodea la sala de la lámpara, fuera, en la tormenta.
  - **Falso 3D:** la torre es un cilindro que gira cuando andas. Tick se queda siempre delante y el mundo da vueltas: los 12 cristales con sus marcos de latón, las costillas del tejado de cobre, los tablones del suelo, la barandilla y las piedras de la torre, y el mar del fondo, que gira con todo. La mitad de atrás queda detrás de la sala de cristal.
  - **El farero** anda por el anillo detrás de Tick (más cerca del cristal, para que Tick pueda pasar por delante). Detrás de la sala se ve más pequeño y desaparece; solo asoma por los cristales ya abiertos.
  - **El objetivo:** ha tapiado la lámpara con contraventanas. Cada estrofa brillan dos (en lados opuestos del anillo, con flechas en el borde de la pantalla que señalan el camino). Delante de una, C en el beat da una vuelta a su manivela (cuatro vueltas, con cuatro muescas que se encienden); a destiempo, la manivela se suelta una vuelta. La ventana del beat es un poco más ancha que la de un salto (×1,3), porque son cuatro vueltas seguidas con el farero encima. Abierta, la contraventana se enrolla hacia arriba y la luz sale por ella cada vez que la lente pasa. Si la luz apunta a cámara, deslumbra la pantalla; si apunta a los lados, barre el mar.
  - **La canción es el combate** (Parte Tres, *lamp-room dirge*): *"Up here... the top"* mientras él se mece en su silla en el balcón; luego una estrofa por fase. La pausa instrumental de cada estrofa se repite hasta abrir sus dos contraventanas, y entonces entra la siguiente. Él canta su letra moviendo la boca con las palabras, y la letra sale con la pelota.
  - **Sus ataques**, de la letra y de él:
    - **Farolazo bajo:** cuando está cerca de Tick, 1 beat de amago y luego barre el suelo con el farol; hay que saltarlo.
    - **Pisotón** (en *"burns"*, *"stamp"*, *"more"*, *"light"*): se agacha, salta y cae en el beat; hay que estar en el aire.
    - **Rodeo por detrás** (en *"round"*, *"way"*, *"door"*): corre por detrás de la sala y sale por el otro lado de Tick, con su farolazo.
    - **Cañonazo del barco fantasma** (en *"ships"*, *"stay"*, *"away"*, *"slow"*): diana en el suelo donde estabas; cae a los 2 beats.
    - **Golpe de mar** (en *"aboard"*, *"sea"*, *"years"*): la espuma sube por detrás de la barandilla dos beats y revienta en ese tramo; no se salta, hay que salir.
    - **Lágrimas del tejado** (en *"kept"*, *"me"*, *"tears"*): tres gotas en tres medios beats, a un lado, al otro y donde estás.
    - **Viento** (en *"shake"*, *"cold"*): te empuja por el anillo.
  - **Cada estrofa más dura:** él anda más rápido y ataca más seguido. La última estrofa (*"Then light it, lad"*) ya no ataca, solo solloza: abres las dos últimas y la lámpara se enciende entera.
  - **Al morir** (3 golpes), se repite solo esa estrofa con su música desde el principio, con sus contraventanas cerradas otra vez.
  - **El final:** la canción salta al crescendo del final, la luz barre el mar y, a los 8 beats, *"There... a sail. She's answering."* y la vela que responde.
  - **Canción:** `tower_plan.py` corta ahora también *"Up here..."* (`top`, 16 beats) y las 6 estrofas de la galería (`gallery`, 16–27 beats). Whisper se comía dos versos (*"...and every night it burns. Ships go by in silence..."*); se re-transcribieron aparte y se mezclaron.
  - **El farero, rehecho como los otros dos jefes:**
    - **Cara por código:** una sola cabeza pintada sin ojos, sin cejas y sin boca (`kHeadFace`, de `art/lighthouse/sheets/42-keeper-face-parts.jpg`, con la línea de la boca borrada con OpenCV; spec en `art/lighthouse/specs/face.json`). Encima, `FaceRig` dibuja los ojos (párpados, pupilas que miran a Tick), las cejas blancas y pobladas (opción nueva `browFill`) y la boca (sin colmillos: `noFangs`). El bigote pintado (`kStache`) va encima de la boca: sube al sonreír, se tuerce con la mueca y aletea al cantar.
    - **Expresiones** nuevas en `FaceRig`: `kLonely`, `kSigh`, `kWeep`, `kGrit`, `kShout`, `kDetermined`, `kDizzy`, `kLaugh` y `kSide`; también usa `panic`, `tender` y `shock`. Todo se desliza de una a otra (`glideFace`) en lugar de cambiar de dibujo. Al cantar, la boca sigue las palabras de la letra mientras las cejas guardan el sentimiento de la estrofa (más triste en cada una).
    - **Chaleco sin mangas** (`kVest`, `art/lighthouse/sheets/43-keeper-vest.jpg`): el abrigo anterior traía las mangas pintadas y los brazos de código salían por fuera de ellas, desde detrás de la cabeza. Ahora los brazos salen de las sisas del chaleco (por detrás de él, así no se ve dónde empiezan), y las manos en reposo cuelgan pegadas al cuerpo.
    - **Guantes:** los dibujos tienen el pulgar a la izquierda (palma a la vista); el de la mano de la derecha de la pantalla va tal cual y el de la izquierda en espejo. Al girar con el brazo, el pulgar queda por fuera con la mano colgando y por dentro con la mano arriba, como una mano de verdad (antes estaba al revés).
    - **La mecedora:** el farero de verdad (la misma marioneta, al mismo tamaño) duerme en una mecedora vista de frente (`kRocker`, `sheets/44-rocking-chair-front.jpg`; la sombra del suelo se borró a mano y `kRockerFront` es su asiento, brazos y patas, que van delante de él). Duerme meciéndose al compás, con el farol en la rodilla, los pies colgando y murmurando su letra con los ojos cerrados; se despierta los dos últimos beats y en el último se levanta apoyándose en los brazos. La mecedora se queda en su sitio meciéndose cada vez menos (ya no sale volando). Sus ataques no empiezan hasta que se ha levantado. Si la canción carga cuando ya estás en la galería, *"Up here..."* vuelve a empezar, ya cantada.
  - **El faro también tiene cara** (*"old girl"*): ojos, cejas y boca por código en la cúpula de cobre, y un bigote como el del farero sobre la cornisa. Duerme con él al principio, se asusta con los pisotones, las olas y cuando golpean a Tick, se ilumina de alegría al abrirse cada contraventana, está triste y sola el resto (con más luz, más tierna) y, al final, feliz. Mira a Tick y, cuando el farero está delante, a él; parpadea. La cara está pintada en un lado de la cúpula (el que mira a Tick al llegar) y gira con la torre: se aplana hacia los bordes y desaparece por detrás.
    - Para revisar las poses: `globalThis.__kpose = 'idle'` (o cualquier otra) deja al farero quieto en esa pose.
    - **Brazos de manguera:** finos, del hombro a la muñeca, con el codo que se dobla hacia fuera (más cuanto más corto el alcance). El guante va en la muñeca y apunta a lo largo del antebrazo. Cada mano va con un muelle que se pasa un poco y rebota, así que nunca salta de pose en pose.
    - Se arregló que los brazos y las piernas se dibujaran a tamaño completo cuando el farero estaba lejos.
  - **Segunda parte: la sombra del farero** (al abrir las 12 contraventanas, en lugar de acabar):
    - Su sombra se separa de él: la parte que no quiere dejar de esperar. *"NO! You'll not take my waiting from me!"* Es un gigante negro en las nubes, recortado por la luz de la lámpara (borde de luz y ojos que arden), detrás de la torre.
    - **Pelea con la luz:** mirándola de frente (con ella delante de ti en la torre que gira), C en el beat le lanza el haz de la lámpara. Tiene 12 golpes y 3 etapas: se hace más pequeña, se mueve más a menudo y ataca más seguido.
    - **Se mueve:** cada pocos compases se desliza alrededor de la torre por las nubes, y hay que seguirla por la galería; una flecha indica hacia dónde.
    - **Sus ataques:** una mano gigante que baja donde estás (sombra en el suelo dos beats antes, hay que salir), un barrido bajo por la galería (hay que saltarlo) y la lluvia de sus recuerdos (las hojas del calendario, tres seguidas).
    - El farero ya está de tu lado: anima ("Now, lad! Again!") y está atado a la sombra por cadenas de niebla.
    - **Música:** los primeros 16 beats del crescendo instrumental (del archivo sin voz), en bucle mientras vive la sombra. Si te tumba, la sombra vuelve entera y el bucle empieza de nuevo.
    - **Al vencerla:** se deshace, *"...Thank you, lad."*, y la canción salta al crescendo del final. Con *"There... a sail. She's answering."* aparece la vela en el horizonte.
  - **El final jugable: el bote.** Con *"I'm coming, love... I'm coming down."* la escena pasa al mar, al pie del faro.
    - Él rema mirando hacia atrás, a su faro (que se aleja, con su luz barriendo el mar), y Tick va en la proa.
    - **C en cada beat** es un golpe de remo: las palas muerden el agua, el bote acelera y el mar pasa más rápido. **Z** salta las olas grandes, que avisan durante 3 beats.
    - La vela de ella se acerca con su farol parpadeando al ritmo. Se llega con el último *"I'm coming, love"*, y la tarjeta final dice cuántos golpes fueron en el beat.
    - Arte nuevo: el bote (`kBoat`) y el velero de ella (`herSail`), de `sheets/45-boats.jpg`.
    - El piloto automático también lo juega: gana con 40 de 40 golpes de remo.
  - **Pulido: más fluido y con algo de miedo** (sin añadir mecánicas):
    - **El farero no da saltos entre poses:**
      - el cuerpo se inclina y se aplasta con suavidad hacia cada pose;
      - al darse la vuelta gira como un recorte de papel (se pone de canto) en lugar de voltearse de golpe;
      - por el anillo acelera y frena en vez de arrancar a toda velocidad.
    - **Truenos:** de vez en cuando, en un compás, cae un rayo. Las nubes se iluminan y, durante un instante, se ve en ellas una cabeza enorme negra con ojos que arden: es su sombra, antes de la segunda parte.
    - **Sus ojos tras el cristal:** cuando el farero rodea la sala por detrás, sus ojos brillan a través de los cristales abiertos.
    - **Los bordes de la imagen se cierran:** una viñeta oscura fija. Con el último golpe late con un corazón que suena bajo la música.
    - **La sombra respira:** se estira y parpadea como algo que no es del todo sólido.
    - **Rendimiento:** al llegar a la galería deja de dibujarse la subida entera (unas 500 imágenes que ya no se ven). Medido en el navegador sin pantalla del servidor: 1–2 ms de lógica y 3–6 ms de dibujo por fotograma. Ese navegador va lento en todo (la pantalla de título se queda en unos 22 fps), así que los fps de verdad hay que verlos en un ordenador normal.
  - **Modo invencible en los prototipos:** en el escenario de pruebas, *Invincible: ON* (antes se llamaba *Lives*) o F2 dentro del faro. Ni los golpes ni la marea cuentan (la marea te devuelve arriba) y el HUD dice INVINCIBLE. Vale también en los niveles de plataformas (los golpes no cuentan, una caída sí), el duelo y la persecución, que ya lo tenían.
  - **Música continua (sin cambios de ritmo ni cortes):**
    - **Cambios de ritmo:** antes cada trozo de la canción sonaba un poco acelerado o frenado para encajar en el ritmo del juego (entre −2 % y +1 %, y el tono cambiaba con ello), y al pasar de un trozo a otro se notaba. Ahora la canción entera se endereza una sola vez a 101,55 exactos con `tools/duel-song/warp_song.py`: cada 8 beats de la pista de beats se estiran con `atempo` de ffmpeg (sin cambiar el tono), se cortan a su largo exacto y se unen con fundidos de 20 ms. La canción y su instrumental reciben exactamente el mismo estiramiento: comprobado que no se desfasan más de 3 ms y que los golpes caen en la misma fase del beat de principio a fin.
    - **El plan de la canción:** `tower_plan.py ... warp_map.json` lo recalcula sobre los tiempos nuevos, y todo suena a velocidad 1. El mapa queda en `art/lighthouse/warp_map.json`.
    - **Fundidos más largos:** las uniones entre trozos se funden en 60 ms, centrados en el beat (antes eran 8 ms).
    - **El nivel espera a la canción:** ya no empieza con la banda provisional para cambiar después a la canción. Mientras carga pone *the band is tuning up...*.
    - **Sin cortes al llegar arriba:** la última estrofa de la subida (o su pausa) termina y *"Up here..."* entra a continuación. Solo salta en el siguiente compás si llegas muy por delante de la canción.
    - **La sombra:** la estrofa que suena termina y entra su música, la marcha fúnebre de las estrofas 4 y 5 de la galería sin voz (51 beats en bucle, demasiado largo para notar la repetición). Al vencerla, el final entra en el siguiente compás y la música de la pelea se funde con él.
  - **La luz, sin adivinanzas:**
    - Durante la pelea de las contraventanas ya no hay haz girando; los cristales abiertos brillan y laten con el beat.
    - Contra la sombra la lámpara es un foco que apunta hacia donde miras: al andar alrededor de la galería lo apuntas. Cuando está sobre la sombra se ve más fuerte y la sombra humea, y entonces C en el beat la golpea.
  - **Animación rubber hose** (estudiada fotograma a fotograma en *St. James Infirmary*, de *Snow-White* de los Fleischer, 1933):
    - **Nunca quieto:** la cadera oscila a los lados en dos beats, las rodillas ceden en cada beat (el cuerpo baja justo después) y el torso se mece.
    - **Paso deslizado:** el pie resbala por el suelo casi todo el paso y patea al final, un paso por beat. Las rodillas se abren al doblarse y los pies se quedan donde pisan mientras el cuerpo se balancea encima.
    - **Brazos de fideo:** las manos dibujan arcos lentos y el brazo se curva hacia atrás respecto a hacia dónde va la mano (arrastre), con una pequeña ondulación.
    - **Cabeza de gallina:** picotea hacia delante un pelín después de cada beat y se inclina al revés que el balanceo.
    - **Peso:** la barriga se asienta un momento después de cada bajada y el bigote sigue los giros de la cabeza con retraso.
  - **Para probar:** `?tower=lighthouse&at=top`, o en el escenario de pruebas *THE LIGHTHOUSE: the gallery fight*, empieza en la galería. El piloto automático (`tools/playtest/tower.cjs --top`) camina hasta las contraventanas, gira la manivela en el beat, salta farolazos y pisotones y se aparta de dianas, olas y lágrimas. **Medido:** jugando perfecto (sin modo invencible) gana en ≈ 2 min con 2–4 golpes.
- **Escaleras más claras:** aviso la primera vez ("hold UP to climb, a rung a beat / tap UP on the beat to climb twice as fast"); mantener ↑ sube un peldaño por beat, ↑ en el beat sube dos, a destiempo resbala uno. La música de abajo se apaga menos (antes casi no se oía) y el audio se despierta con la primera tecla si se entra directo por enlace.
  - Canción: el encargo para Suno está en `art/lighthouse/SUNO.md` (lamento en menor, 6/8 a 100 BPM, la letra canta lo que pasa en el nivel).
  - Pendiente: la canción (y sincronizarla con el nivel).
- **Los fondos se reutilizan en bucle:** el mismo tramo de pared se repite (con los accesorios cambiando) para alargar el nivel sin dibujar más.
- **La pelea final, fuera, en la galería de la linterna (decidido, rehecha):** el balcón de hierro que rodea la sala de cristal, en plena tormenta. La torre gira en falso 3D al andar y el farero aparece y desaparece por detrás de la sala. Ya no se devuelven rayos (eso es de Miss Pirouette): él ha tapiado la lámpara con contraventanas y hay que abrirlas a manivela en el beat. Detalle en *La galería* más abajo.
- **La marea sube** por debajo al ritmo de la canción: quedarse esperando es ahogarse.
- **La canción manda en la subida:** la siguiente estrofa entra cuando Tick alcanza el siguiente rellano; mientras no llega, se repite el estribillo sin voz y la marea sube un poco más en cada repetición.
- **Valentía:** la luz del faro barre la pantalla; a oscuras hay que saltar a ritmo confiando en lo que se vio. Caminos valientes opcionales por fuera, con premio.
- **Ataques anunciados por la letra:** olas que revientan en el beat, la sirena que empuja, gaviotas en picado, relámpagos que lo iluminan todo un instante, barcos en el horizonte (señuelos: *"Ship ahoy!... no, it's not her"*), la lente que gira en la sala de arriba.
- **Momento estrella y final:** Tick llega arriba y la lámpara está apagada: el farero ya no se atreve ni a encenderla. La encienden juntos en el beat exacto (*"Light it up!"*) y, a lo lejos, una vela responde. El farero baja por fin al bote y rema hacia la luz.
- **Canción:** *Keep the Light On*, saloma marinera en 6/8 con acordeón, violín y voz de barítono viejo, y la sirena del faro como segunda voz: `art/lighthouse/SUNO.md` (prompt para batalla, con pausas instrumentales tras cada estrofa).
- **Arte:** prompts del farero (hoja de piezas), del faro con cara, del interior por pisos de joven a viejo y de la sala de la lámpara en `art/lighthouse/PROMPTS.md`.
- **Cámara (decidido):** sigue a Tick, con margen hacia arriba, y alterna tres modos según la canción: *seguir* (la subida), *rellano fijo* (cada rellano se encuadra entero como una habitación, ahí pasan los momentos fuertes de la estrofa y es un respiro) y *empujón* (en tramos concretos, sobre todo en la tormenta, sube sola unos segundos y hay que seguirla).
- **Marea (decidido): sube a oleadas, nunca recta.** Respira con la música (sube en el tiempo fuerte y baja un poco después); sube despacio mientras canta y deprisa si se repite el estribillo (esperar se castiga); crecidas grandes anunciadas por la letra (*"Mind the TIDE"*, *"The tide is rising"*), avisadas con espuma y un rugido; retrocede un poco al llegar a un rellano o tras un camino valiente (premio); cada fase más agresiva (tranquila por dentro, a golpes en la tormenta, quieta abajo en la sala de la lámpara). Regla de justicia: nunca adelanta a lo que pide la canción; quien juega bien no es alcanzado.
- **Daño al jefe (decidido, rehecho):** abrir las 12 contraventanas de la sala de la lámpara, dos por estrofa. Cada una abierta deja salir la luz (la lente la barre por esa ventana) y le duele; las 12 abiertas, llega el momento estrella. No hay barra: la lámpara cada vez más encendida es la barra.
- **Objeto perdido para Elias (decidido):** la botella con la carta que el farero nunca envió.
- **Todo al ritmo:** la marea, la luz que gira, las olas, las gaviotas y los relámpagos van al compás de la canción (la mecánica central del juego).
- **Orden y paleta (decidido):** va justo después de Miss Pirouette, así que es el primer jefe en **sepia puro** (1930): el ladrillo del faro es un marrón oscuro frío, nada fuera de la gama sepia (la progresión del juego: blanco y negro → sepia → Technicolor de dos tonos → todo color).
- **Arte por kit modular** (la subida dura unos 3 minutos): tramos de pared que se repiten en tres edades, escalones, rellanos y objetos sueltos, en `art/lighthouse/ASSETS.md`.

**7. The Echo (la soledad con uno mismo).** La sombra de Tick, que **repite lo que haces un compás después**. Si dudas, ella duda. *Momento estrella:* dejáis de imitaros y bailáis juntos.

**8. Maestro Baton / The Last Reel (el fin del tiempo).** El director que quiere bajar el telón del cine para siempre. Popurrí de todas las canciones, y cada jefe al que diste su final vuelve a tocar su parte contigo. Termina con el nivel en silencio de medianoche (idea 14).

**Extras (encore o contenido adicional).** **Lady Lullamoon**: la luna con insomnio, nivel de sigilo; se duerme por fin y amanece. **Sir Tear-Off**: un calendario de pared frenético al que se le arrancan las hojas; persecución en la que cada hoja es un peligro y las estaciones (y el estilo musical) cambian a mitad de la canción.

*Conceptos anteriores aparcados* (podrían volver si encajan con el tema): Madame Gramola (descartada), Baron Bonejangle (esqueleto con costillar-xilófono), Captain Squidwhisker (integrado en el farero) y Mister Thunderhead (nube con chistera, nivel Vehicle).

**Reglas de diseño de jefes:**
- **Implacables** (pilar 3): *souls-like* + Cuphead + Billie Bust Up. El listón, medido con los pilotos automáticos (§11.8):
  - el juego perfecto gana sin recibir golpes;
  - el juego torpe (±70 ms, 15 % de reacciones perdidas) pierde, normalmente antes de la última fase;
  - un buen jugador que lo prueba por primera vez (±35 ms, 5 %) suele perder y aprende los patrones.
  - Cada fase es más densa que la anterior: más ataques por compás y ataques superpuestos (saltar y devolver en el mismo beat, notas mientras el suelo está cubierto, una persecución con notas volando).
- Cada jefe tiene un **momento estrella** (un gag visual grande sincronizado con el clímax de la canción) que también es **su final** (§3).
- Cada jefe encarna una cara del tiempo o de la soledad, y su mecánica la cuenta.
- Cada jefe tiene un rasgo de silueta reconocible al instante (nada de "mancha negra con ojos": siluetas variadas).
- Cada jefe tiene unas **líneas alternativas** de burla (cuando fallas) y de nervios (cuando vas bien).

### Cómo se crea un jefe nuevo
Cada jefe es **su propio nivel**, con su tipo de juego (Duel, Tower, Last Call…), su mundo, su cuerpo y sus eventos. Nada visible se copia del tren. Lo único compartido es el motor invisible: tempo y sincronía con la letra, cara y marioneta, peligros anclados a palabras, comprobador de justicia, marcas de ensayo y escenario de pruebas.

Cuando se pide "crea el jefe X":
1. **Ficha del jefe** (Claude): parte de esta sección. Se escriben la mecánica concreta, el momento estrella, los escenarios por partes de la canción y una lluvia de ideas de eventos ligados a su letra y a su mundo. Se aprueba antes de construir.
2. **Lo que se pide al autor**, con los prompts ya escritos y adaptados al jefe:
   - la hoja de piezas del personaje, según su cuerpo (ruedas, piernas, tutú, peana, cuerpo flotante…);
   - las hojas de piezas de su decorado, una por escenario;
   - los objetos propios de sus eventos;
   - la canción y su letra. Si hace falta, Claude escribe la letra para que anuncie los eventos y prepara el prompt para la IA de música.
3. **Lo que construye Claude:**
   - el tipo de nivel, si es la primera vez que se usa;
   - la marioneta con su cuerpo y sus gestos propios;
   - los escenarios;
   - los eventos;
   - la sincronía con la canción;
   - la comprobación.
4. **Revisión:** hojas de fotogramas antes de dar cada paso, y la versión jugable en el enlace de pruebas.

| Tipo de nivel | Estado |
|---|---|
| Chase | ✅ (Old Smokestack) |
| Duel | ✅ Miss Pirouette (`src/scenes/DuelScene.ts`), jugable desde el Bijou, con su canción de Suno adaptada a lo que dure el combate |
| Last Call, Tower, Call & Response, Lullaby, Vaudeville | por construir, con su primer jefe |

### Demo (alcance)
- **Primero solo el Jefe 1, Old Smokestack (Chase)**, hasta pulirlo. Después, Miss Pirouette (Duel) y el resto.
- Pantalla de título, carteles de título, *game over* con quemado de película y rebobinado, y pantalla de victoria con rango.
- Más adelante: mapa del cine con las bobinas y un editor de ritmo (ver §10).

### Old Smokestack: estado actual ✅
- Locomotora dibujada por código: cara con ojos de porción de tarta, bigote de morsa, chimenea con forma de chistera, ruedas con bielas, quitapiedras y un brazo de manguera con guante.
- **Cuerpo de goma** (deformación global del dibujo, `Ink.warp`):
  - La caldera respira en cada beat y el cuerpo ondula mientras canta.
  - Se inclina con un muelle: se echa atrás para coger impulso, se lanza al embestir y se balancea al frenar.
  - La chimenea-chistera se estira al echar humo o toser.
- **Mecánica viva:**
  - Rebote de "chugga" en cada corchea.
  - Pistón con biela de manguera y chorros de vapor del cilindro.
  - Campana que se balancea al ritmo.
  - Silbato que se estira y suelta vapor en cada TOOT!
  - Chispas en las ruedas al embestir.
- **Expresión:**
  - Los ojos siguen a Tick.
  - Las cejas pasan de enfadadas a preocupadas.
  - Bocas anchas o redondas según la sílaba, una "O" enorme y bocanadas de humo al gritar.
  - Un bigote que se levanta, gotas de sudor y un quitapiedras que castañetea de nervios.
- **Reacciones:**
  - Se ríe a carcajadas (ojos cerrados y palmadas en la caldera) cuando Tick recibe un golpe.
  - Tose al lanzar carbón o anillos de humo.
  - Señala al cielo antes de que caiga algo.
  - Dirige la banda con el brazo mientras canta y cierra los dos puños al embestir.
- Peligros: huecos en la vía, vagón, yunques y piano que caen del cielo, palabras-plataforma, ondas del silbato, carbón vivo que salta en cada beat, anillos de humo, embestidas y el túnel a oscuras.
- **Eventos ligados a la canción** (`src/entities/events.ts`), primera tanda:
  - "Tickets, please…" (compases 24–30): picar el billete con saltos a tempo; si es válido, el tren se retrasa;
  - "Tick-tock… your ticket's overdue" (118, 230, 315): la picadora gigante muerde la vía;
  - paso a nivel en el pueblo fantasma (122, 124);
  - "sixty cuckoo clocks" (152, 154): cucos saltando a la vía;
  - "I ran down a grandfather" (156): el péndulo del reloj de pie fantasma.

  Todos se pasan saltando en el beat (comprobado jugando con las vidas activadas). **Integrados en el ambiente:** nada aparece de golpe. El billete lo lanza el propio tren desde la cabina y el viento lo deja revoloteando sobre Tick; la picadora la maneja estirando su brazo de manguera; el paso a nivel, los cucos (clavados en los árboles muertos del cementerio) y el reloj de pie (una lápida-reloj del cementerio que se despierta, abre la puerta y saca el péndulo) llegan desde fuera de pantalla con el decorado.

  Segunda tanda:
  - **Cambio de agujas** (estribillo 1, 98–110): Tick pisa la palanca de un desvío del pueblo. El tren llega a las agujas, se queda atrás hasta salir de la pantalla por la izquierda y vuelve a entrar con un silbido por la vía del fondo, más pequeño, detrás de las casas. Al acabar la frase hace lo mismo al revés: sale de la pantalla y regresa por la vía principal. Nunca se le ve deslizarse de una vía a otra.
  - **El depósito de agua** (solo de silencio, 138–146): el tren se para a beber en el depósito del pueblo (traga con cara de gusto, chorro en arco hasta la boca). Mientras la banda calla, Tick corre solo y el cuadro se oscurece. Al acabar, silbido, humo por las orejas y vuelve a toda prisa.
  - **La llave de cuerda** ("I'll unwind your spring", 196–202): el brazo del tren alcanza la corona de Tick y le gira una llave al revés. La cuerda baja más rápido y se oye el carraspeo de la llave cada medio beat.
  - **Los relojes fantasma** ("forty pocket-watches", 146.5 → puente): cinco fantasmas de relojes aplastados salen del cementerio y siguen a Tick dando saltitos al beat. Con cada golpe (las caídas también cuentan) se va uno. Los que siguen con él en el puente roto vuelan por delante y se aplanan como tablones sonrientes entre las palabras-piedra: escalones de más.

  Tercera y cuarta tanda (con esto están los 14):
  - **La señal en rojo** ("…here comes my favorite note…", 66): Tick llega a una señal de vía y el brazo cae a peligro. La canción se para como un disco al que le cortan la corriente: música, beat y cámara. El tren frena justo detrás de Tick y te mira fijamente. Silencio, solo el tic-tac, hasta que la señal se abre y llega el TOOT!. Si Tick se mueve mientras está en rojo (un paso, un salto, un dash), recibe un golpe.
  - **El piano funerario** ("…played your funeral", 193–196): el piano cae justo detrás de Tick y toca su marcha fúnebre. Su teclado sale del hueco que hay delante y hace de puente. Las teclas se hunden con las notas de la marcha (193 y 195): hay que saltarlas en esa nota. Cada paso sobre una tecla suena.
  - **Por los techos de los vagones** (estribillo 2, 212–222): tres vagones desbocados ruedan por la vía, más despacio que Tick. Se sube al primero de un salto (212) y salta los enganches (215, 219). El tren mira hacia atrás por encima del hombro. Fallar un salto es chocar contra el vagón siguiente.
  - **Parar el tiempo** ("Tick-tock, little clock", embestida de 226): si Tick llega con una racha de 3 saltos a tiempo (los de los vagones), congela el tiempo un compás: destello, anillo de marcas de reloj, "TIME STOP!" y la imagen en gris de foto fija con el jefe a media palabra. Al volver, la embestida se queda en nada y el tren se lleva un susto. Sin racha, la embestida llega como siempre.
  - **El túnel a la escucha** ("I can hear you tick-tick…", 277–282): en cada "tick-tick" el tren se lleva la mano a la oreja y Tick se mete en un nicho de la pared. Hay que no hacer nada: un salto o un dash en ese momento y el tren le oye (golpe). Durante toda la frase, el faro barre las paredes despacio, como un reflector. Sustituye a los tres huecos de medio beat que había ahí.
- **El viaje** (§8.2b): la persecución pasa por seis escenarios mientras el reloj avanza de la tarde al amanecer:

  | Parte de la canción | Beats | Escenario | Hora |
  |---|---|---|---|
  | Intro y estrofa 1 | 0–96 | Campos secos: árboles muertos con cuervos, postes de telégrafo torcidos, un espantapájaros con sonrisa cosida | 16:30 → 18:00 |
  | Estribillo 1 y solo de silencio | 96–146 | Un pueblo fantasma: casas torcidas con ventanas como ojos enfadados, depósito de agua, semáforo de vía caído, el reloj de la estación parado a las 11:59 | se pone el sol |
  | Estrofa 2 ("forty pocket-watches, sixty cuckoo clocks") | 146–210 | El cementerio de relojes: relojes de pie como lápidas, cucos muertos en los árboles, montones de relojes aplastados, cruces hechas con agujas | anochece, sale la luna |
  | Estribillo 2 e interludio | 210–256 | Bosque de pinos a medianoche, la montaña acercándose, ojos entre los arbustos y un búho | medianoche |
  | Puente: el túnel | 256–292 | **Un túnel de verdad**: portal de piedra, paredes de ladrillo, vigas de madera y faroles apagados; salida por otro portal | (el tiempo pasa a oscuras) |
  | Estribillo final y abismo | 292–341 | El desfiladero: mesetas, peñascos y buitres | amanece mientras el tren se estrella |
- Final: un abismo enorme. Las palabras que canta el jefe (BRIDGE, OUT?!, NO!, NO!, NO!, NO!) caen como piedras por las que Tick va saltando. La locomotora sigue corriendo en el aire, se da cuenta, dice adiós con la mano… y ¡KER-RASH! La canción sigue sonando bajo el cartel de victoria.

---

## 8. Arte y animación


### 8.0 Estilo "cel" (prueba en Old Smokestack, opción A: el color de la época de cada jefe)

Inspirado en el vídeo de desarrollo de Moylo: color plano, tinta limpia y uniforme, fondos que se apartan, animación a doses, efectos dibujados.

- **Aplanado:** `tools/art/flatten.py --tones bw|sepia --outline 9 piezas.png --out carpeta` deja cada pieza en 4 tonos planos de la paleta de la época, limpia las motas, conserva las líneas de tinta del dibujo y dibuja un contorno de tinta uniforme alrededor. Las zonas negras grandes (sombrero, bigote) reciben una media luna de brillo del segundo tono, como en los acetatos pintados.
    - Los originales del tren están en `art/smokestack/cel-src/`; las piezas planas, en `public/art/smokestack/`.
    - Ojo: `npm run art -- smokestack` las vuelve a sacar de la hoja, así que después hay que volver a pasar `flatten.py`.
- **Tick y los objetos también planos:** Tick (cuerpo, corona, guantes, zapatos) y los objetos de la persecución (carbón, piano, vagón, barreras, señales, palancas, cucos, relojes fantasma, depósito de agua, farolas, espantapájaros...) pasan por `flatten.py --outline 6`. Los originales están en `art/textures-cel-src/`. Tick sale así en todos los niveles.
- **Copia limpia de cine:** `FilmPipeline` tiene `clean` (0–1). Con 1, el blanco y negro pasa a papel crema claro con tinta casi negra y menos contraste aplastado, y el grano, los arañazos, el parpadeo y la viñeta bajan un 70–75 %. La persecución lo pone a 1 (`this.film.clean = 1` tras `addFilm`); los demás niveles siguen con la película vieja hasta aplicarles el estilo.
- **Fondos que se apartan:** entre los planos del decorado de la persecución hay tres velos del color del papel (0xf6f3ea), más densos cuanto más cerca del fondo: 0,62, 0,42 y 0,3 (`HAZE` en `src/world/Scenery.ts`). La primera pasada (0,4/0,24/0,2) no se notaba. Así el personaje, plano y entintado, siempre destaca. Son opacos por capas: nada se transparenta (el sol sigue detrás de las colinas). De noche y a oscuras se aclaran.
- **A doses:** la marioneta del tren se redibuja entera 12 veces por segundo, posición incluida, y mantiene el dibujo entre medias; las poses de golpe se sostienen hasta que acaban.
- **Estrella de impacto:** en cada golpe fuerte de la canción, detrás de su cara aparecen dos dibujos de una estrella blanca con borde grueso de tinta y trazos que salen disparados.
- **Logo y tarjeta final:**
    - el logo del título es más grueso, con sombra negra desplazada;
    - al ganar la persecución, antes de los resultados, sale una tarjeta con TIME'S END enorme sobre un fondo empapelado con el tren y *COMING SOON TO STEAM*.
- **Pendiente:** poses clave dibujadas a mano (anticipación, golpe, susto, risa) para intercalar sobre la marioneta. Hace falta generarlas a partir de una hoja del tren que coincida con sus piezas, y la hoja original no está en Magnific.

### 8.1 Estilo
- **Rubber hose:** extremidades curvas sin codos, guantes blancos, ojos de porción de tarta y siluetas redondas.
- Animación de personajes **"a doses" (12 fps)**, mientras que el juego y la física van a 60 fps.
- **Line boil:** el trazo tiembla ligeramente cada pocos fotogramas, como un dibujo a mano.

### 8.1b Técnicas de animación de los personajes ✅
Inspiradas en cómo se animan los dibujos de goma (también en 3D): no se copia ningún personaje, solo las técnicas.
- **A doses (12 fps):** Tick y los jefes se redibujan 12 veces por segundo, aunque el juego vaya a 60.
- **Smears:** en los movimientos rápidos, el dibujo se estira durante un fotograma o dos.
  - En la embestida del tren, el cuerpo se alarga en la dirección del movimiento y deja líneas de velocidad.
  - Los barridos rápidos del brazo dejan una estela desde donde estaba la mano en el dibujo anterior.
  - En el dash de Tick, se estira a lo ancho con imágenes residuales.
- **Poses clave en los acentos:** en cada palabra gritada y en el pico de cada embestida, el jefe salta a una pose exagerada (alto y estrecho, ojos enormes, brazos arriba) y la **mantiene** unos fotogramas sin redibujar, como un "golpe" de dibujo animado. Tick hace un "ta-da!" (alto, brazos arriba) en cada salto PERFECT.
- **Actuación secundaria** (`src/rig/Acting.ts`), compartida por todos los personajes:
  - **Parpadeos:** al azar, a veces dobles y **siempre que giran la cabeza**, como hacen los animadores.
  - **Giro de cabeza en falso 3D:** los rasgos del centro de la cara se desplazan más que los de los bordes y la cara se estrecha hacia el lado del giro, mediante un muelle rápido con un poco de rebote. El jefe canta mirando al público y, cuando calla, gira la cara hacia Tick; en los acentos se vuelve de golpe al público.
  - **Cabeza:** asiente en cada beat mientras canta, con un cabeceo grande en los acentos. Se ladea con la canción, ladea la cabeza con curiosidad cuando está parado y tiembla si está nervioso.
  - **Cejas:** saltan arriba en los acentos.
  - **Miradas:** de vez en cuando echa un vistazo al público.
  - **En Old Smokestack**, la cara es una "cabeza" propia sobre el frontal de la caldera: gira, se ladea y asiente sin mover la locomotora.
  - **En Tick:**
    - al cambiar de dirección se estrecha pasando por una vista de frente en vez de darse la vuelta de golpe;
    - parado, planta los pies;
    - al rato, da golpecitos con el pie al ritmo, mira alrededor y ladea la cabeza;
    - si sigue esperando, se pone las manos en la cintura.
- **Un repertorio grande y variado** (`src/entities/SmokestackActs.ts`): Old Smokestack tiene 23 actuaciones propias, cada una con poses de brazos, cara, cuerpo y objetos.
  - **Las actuaciones:**

    | Grupo | Actuaciones |
    |---|---|
    | Saludar y presumir | quitarse el sombrero-chimenea, darse palmadas en la caldera, bailar en el sitio, hacer una reverencia |
    | Gestos con la mano | consultar el horario, retorcerse el bigote, pedir silencio con el dedo, hacer oreja con la mano, llamar a Tick con el dedo, contar con los dedos, frotarse las manos, regañar con el dedo, mirar atrás haciendo visera |
    | Reacciones | bostezar, mirar dos veces sin creérselo, echar vapor por las orejas, guiñar el ojo, estornudar hollín, encogerse de hombros, llorar con pañuelo (lágrimas de cocodrilo), entrar en pánico |
    | Amenazar | mirar fijamente a Tick sin parpadear, carcajada malvada con los colmillos fuera |

    Objetos y efectos: pañuelo, horario, lágrimas, vapor por las orejas, nube de hollín, dedos levantados y la chimenea que se levanta como un sombrero.
  - **Un "director"** en la persecución elige qué hacer:
    - **actúa la letra:** "howdy" → se quita el sombrero; "forty… sixty…" → cuenta; "wouldn't it be a pity" → llora con pañuelo; "I can hear you" → hace oreja; "what's THAT?!" → mira dos veces; "the BRIDGE is OUT?!" → pánico; "Choo-choo!" → reverencia;
    - **improvisa** en los compases instrumentales;
    - **reacciona:** con un combo de 6 mira dos veces y con 12 le sale vapor por las orejas.

    Nunca repite la misma actuación dos veces seguidas, y si hay un peligro en camino, el gesto de avisar (señalar el cielo, el puño de la embestida) tiene prioridad sobre la actuación, aunque la cara siga actuando.
  - **Sentado en el Bijou**, también hace alguna actuación cada pocos segundos y se quita el sombrero si Tick está cerca.
- **Un villano turbio, no un abuelo simpático.** En la persecución (`villain = true`) Old Smokestack tiene cara de malo:
  - **la cara:** placa de la cara sucia con manchas de hollín, ojos hundidos en cuencas oscuras, pupilas pequeñas, párpados siempre a media asta y cejas fruncidas aunque esté tranquilo;
  - **la boca:** en reposo, una mueca torcida con un colmillo; al sonreír, una sonrisa ancha con colmillos; al reírse, una carcajada con colmillos arriba y abajo;
  - **las actuaciones son siniestras:**
    - se quita el sombrero y hace la reverencia entornando los ojos y girando la cara;
    - se da palmadas lentas en la caldera;
    - en vez de bailar, se balancea encima de Tick;
    - el guiño es un golpecito en la nariz ("tú y yo sabemos algo");
    - llora con el pañuelo y a mitad asoma una sonrisa malvada;
    - bosteza y termina mirando de reojo;
  - **las improvisaciones** entre versos son sobre todo mirar fijamente y la carcajada;
  - **en el túnel**, a oscuras, los ojos se vuelven dos cuencas negras con un punto de luz amarillenta (el filtro de película tiene una tercera luz pequeña sobre sus ojos, `light3`).

  Ya liberado y **sentado en el Bijou** (`villain = false`) vuelve a ser amable: la mueca y la carcajada se convierten en sonrisa y los ojos entornados en ojos cerrados de gusto.
- **Reacciones de Tick:**
  - mira hacia atrás mientras el tren coge carrerilla para embestir;
  - se sobresalta (ojos enormes y brazos arriba) cuando empieza la embestida;
  - ve estrellitas un momento cuando le dan.
- **Sincronía labial por fonema** (`src/core/visemes.ts`): cada palabra cantada se convierte en una secuencia de bocas: labios cerrados (M, B, P), dientes sobre el labio (F, V, TH), abierta, ancha (A, I), media (E), redonda (O) y fruncida (U, W, OO). Las vocales duran el doble, y la "e" muda del final se ignora. La boca recorre la secuencia mientras se canta la palabra; al gritar, una "O" enorme.

### 8.2 Técnica (demo: todo generado por código)
- **Rig por piezas:** la cabeza, el torso y los guantes son formas vectoriales, y las **extremidades son curvas Bézier gruesas** controladas por código. El estiramiento y aplastamiento van sincronizados al beat.
- **Shader de película** (post-proceso): grano, rayas verticales, motas de polvo, viñeta, parpadeo de brillo y vaivén de la imagen.
- **Paletas por época:** `bw1928`, `sepia1930`, `twoStrip1932` y `full1935`, aplicadas por shader (así el mismo arte sirve para todas las épocas).
- **Fondos:** capas con *parallax*, con textura de acuarela o papel generada por código.

### 8.2b Escenarios: cada jefe es un viaje ✅
Para que el nivel se sienta como un recorrido y no como un fondo que se repite, el fondo cambia mientras avanza la canción (`src/world/Scenery.ts`, `sceneSets.ts` y `SceneryArt.ts`).
- **Tono:** el lado oscuro de los dibujos de los años 30. Nada de nubes ni árboles sonrientes: árboles secos, cuervos, un espantapájaros, un pueblo abandonado, relojes muertos, ojos en los arbustos y un hombre en la luna que te vigila con media sonrisa.
- **Escenarios (`sets`):** cada uno define una capa lejana, una capa media, cosas en el cielo y dos filas de decorado (la del medio y la cercana). Ya existen `dusk`, `town`, `graveyard`, `pines` y `gorge`. Cada jefe nuevo tendrá los suyos (dibujados en `SceneryArt.ts` y declarados en `sceneSets.ts`).
- **Cómo cambian:**
  - las capas lejanas se funden de un escenario al siguiente (8 beats; `dissolve: 0` lo hace de golpe, útil si cambia mientras se está dentro del túnel);
  - el decorado **llega desde la derecha**: cada árbol o casa pertenece al escenario por el que pasa el tren cuando ese objeto llega al centro de la pantalla, así que el pueblo aparece a lo lejos y se va acercando;
  - todo sigue bailando al ritmo, pero las casas y las piedras se balancean menos que los árboles.
- **La hora del día:** el nivel marca qué hora es en cada beat y el cielo la sigue: el color del cielo, el resplandor del horizonte al atardecer y al amanecer, el sol que se pone detrás de las colinas, la luna que sale y las estrellas.
  - De noche la imagen se oscurece (el mismo filtro del túnel, más suave), pero Tick y el faro del tren siguen iluminando, y las colinas lejanas se vuelven siluetas.
  - De noche los ojos del jefe también brillan.
- **Túneles de verdad:** si el nivel lo pide (`"tunnel": "brick"`), cada evento `tunnel` se convierte en un túnel con portal de piedra a la entrada, paredes de ladrillo, vigas de madera, faroles colgando que se balancean al ritmo y otro portal a la salida. Tick entra por el portal justo en el beat del evento.
  - **Se ve de lado, como un corte de montaña de dibujo animado:**
    - la montaña está delante del tren (roca dibujada, `rocktile`, recortada a su silueta y repasada con tinta), así que la chimenea y el sombrero se meten en la roca al entrar;
    - el túnel está excavado en su pie a la altura de la vía (330 px de alto): las dos bocas llevan pilares y arco de dovelas de piedra;
    - dentro se ven la pared del fondo de ladrillo, las vigas de madera de suelo a techo y los faroles colgando del techo de roca, todo en sombra.
  - La pared de ladrillo dibujada se repite en las dos direcciones sin costura (`"tiles"` en `textures.json`), y la roca también (`"type": "tile"`).

### 8.3 Personajes dibujados: la marioneta por capas ✅ (prototipo con Old Smokestack)
Sin animador, la forma más fluida de usar dibujos de verdad es una **marioneta**: el personaje se dibuja una sola vez, separado en piezas, y el código lo anima de forma continua, a 60 fotogramas por segundo.
- **Lo que se dibuja (una hoja de piezas):** el cuerpo sin brazos y con la cara vacía, el sombrero, el bigote, tres guantes (abierto, puño, señalando) y una rueda.
  - **Guantes:** vemos el lado izquierdo del personaje, así que la mano de delante es una mano izquierda vista por la palma: los tres guantes deben tener el pulgar a la derecha. Si la IA dibuja alguno al revés, `"flip": ["gloveFist"]` en `art.json` lo invierte al recortarlo (en Smokestack, el puño y el que señala).
  - En el juego, el guante solo gira, nunca se espeja, y gira de forma suave: al empezar un gesto nunca da la vuelta de golpe.
  - **Lo que agarra:** con el brazo largo la mano siempre es un puño, y el objeto se coloca en el centro del puño, detrás del guante:
    - las tenazas atraviesan el puño con las mandíbulas hacia abajo;
    - la llave de cuerda se agarra por el ojo. El prototipo actual está hecho con una IA de imágenes (`art/smokestack/parts.jpg`); el prompt está en el historial del proyecto y sirve para cualquier jefe.
- **Enemigo nuevo, de forma automática (una imagen y un comando):**
  1. `npm run art -- new <id> --desc "qué es el personaje"` crea `art/<id>/` con `PROMPT.txt` (el prompt para la IA de imágenes, con las piezas en orden fijo: cuerpo sin brazos y con la cara vacía, sombrero, bigote, tres guantes y rueda) y `art.json`. Con `--no-wheel`, `--no-hat` o `--no-mustache` se quitan esas piezas.
  2. Se le pasa `PROMPT.txt` a la IA y la imagen se guarda como `art/<id>/parts.png`.
  3. `npm run art -- <id>` lo hace todo solo:
     - recorta cada pieza y quita el fondo;
     - las nombra por su orden en la hoja (el cuerpo es la más grande);
     - encuentra la cara (el área clara y redonda de delante), el suelo, el morro, la parte de arriba (chimenea o cabeza) y las ruedas (círculos que tocan el suelo);
     - escribe `public/art/<id>/` y dibuja `art/<id>/preview.png` para comprobar lo detectado.

     Cualquier medida se puede forzar a mano en `art.json` (`"anchors"`).
  4. `?puppet=<id>` en la URL abre el **visor de marionetas**: el personaje en 12 escenas a la vez (reposo, cantando a cámara, carcajada, mirada fija, lágrimas falsas, guiño, saludo, horario, aviso, embestida, susto, pánico). `←` y `→` cambian de personaje.
- La misma clase de marioneta sirve para cualquier hoja (`new Smokestack(escena, '<id>')`); las ruedas, el sombrero, el bigote y los guantes son opcionales. `"bossArt": false` en `game.json` (o `?art=0`) vuelve al dibujo por código.
- **Decorado y objetos dibujados con IA:** se piden con los prompts de `art/<jefe>/PROMPTS.md`, numerados (los de Smokestack son 17, más Tick aparte). Cada imagen se guarda como `art/<jefe>/NN.png` (o `.jpg`), y `art/<jefe>/textures.json` dice qué hay en cada una:
  - **hoja de objetos:** nombres en orden de lectura;
  - **tira de fondo:** un nombre.

  `npm run art -- <jefe>` las recorta (`tools/art/slice_textures.py`) y deja `art/<jefe>/textures-preview.png` para comprobarlas.
  - **Objetos:** se quita el blanco de alrededor y se reparten los trocitos sueltos.
  - **Tiras:** se quita el blanco de encima y se cortan donde el perfil coincide en los dos extremos, para que se repitan sin costura.

  El resultado va a `public/art/textures/`. Al arrancar, el juego usa cada imagen **en lugar del dibujo por código del mismo nombre** (`src/fx/artTextures.ts`):
  - la ajusta a su sitio: las tiras, al ancho de la pantalla; el decorado, a su altura; los objetos que caen, a su caja;
  - le añade los tres fotogramas de "línea viva" (un temblor suave, 8 veces por segundo).

  Las imágenes que aún no estén se siguen dibujando por código.
  - **Objetos de los eventos:** se cargan como `art:tex:<nombre>` y cada evento los usa si existen; si no, los dibuja por código.
    - `piece()` en `src/entities/events.ts` crea la pieza girando sobre su punto marcado (`pivot`) y la escala por la distancia hasta `tip`.
    - `piecePoint()` da dónde cae en pantalla otro punto marcado, por ejemplo la esfera del reloj o la bisagra de la palanca.
  - **En Smokestack:**
    - el tren sostiene el billete (con los agujeros dibujados encima), la picadora (abierta o cerrada) y la llave de cuerda (delante del puño, con el ojo de la llave estrechándose al girar);
    - la barrera del paso a nivel gira sobre su bisagra y sale volando al pasar el tren;
    - los árboles del cementerio llevan su reloj de cuco (en espejo, mirando a la vía) y el pájaro sale con un muelle desde la puerta;
    - el reloj de pie despierta con ojos sobre su esfera en blanco, abre la puerta y balancea la bola dibujada (del tamaño de la zona que golpea);
    - la palanca de agujas gira sobre su eje;
    - los relojes fantasma se estiran en tablones en el puente.
  - **Detalles del recortador:**
    - si los dibujos se tocan (hierba a sus pies), lo reintenta con trazos más finos y, si hace falta, cortando por los huecos blancos;
    - `"seeThrough"` vuelve transparentes los huecos blancos encerrados (entre las tablas de una valla);
    - `"anchors"` marca puntos que el juego necesita, como el caño del depósito de agua (`"rightmost"`), que el evento usa para el chorro.
  - **Tick** también está dibujado con IA (`art/tick/`, generado con Magnific): caja, corona, tres guantes y zapato. Se colocan sobre su esqueleto por código (`src/entities/Player.ts`, dibujado en capas: detrás, cuerpo y cara, delante). Los brazos y piernas de manguera y la cara de la esfera (ojos, bigote de agujas, boca) siguen siendo código y siguen animándose. Sin las imágenes, Tick se dibuja entero por código, como antes.
  - **Smokestack:** las 17 hojas están hechas.
    - 5 las hizo el autor: 4, 6, 7, 8 y 9.
    - 12 se generaron con Magnific desde esta sesión (plan gratuito, 20 imágenes al día) y se revisaron una a una.
    - La hoja `16b` rehace la picadora cerrada y la llave de cuerda, que habían salido mal.
    - La red de la sesión no deja descargar el original de Magnific, así que se usa su copia de 1024 px.
- **Cómo se anima (todo continuo, nada salta):**
  - **el cuerpo** es una malla (`Phaser.GameObjects.Mesh`) cuyos vértices pasan cada fotograma por la misma deformación de goma que el dibujo por código: respira, se estira en los acentos, se inclina al embestir y ondula al cantar;
  - **las ruedas** giran y la biela sigue a las manivelas;
  - **la cara** es un rig por código (`src/entities/FaceRig.ts`) dibujado encima del frente redondo. Tiene controles continuos: cada ceja (altura y enfado), párpados de arriba y de abajo que tapan el ojo, tamaño del ojo y de la pupila, mirada, y boca (apertura, anchura, sonrisa, mueca torcida, dientes, colmillos, lengua, mofletes).
    - Hay 18 expresiones: mueca, sonrisa ladeada, sonrisa malvada, carcajada, furia, susto, tramar, mirada amenazante, lágrimas falsas, chulería, guiño, inocencia, preocupación, pánico, bostezo, regodeo, escuchar y sospecha.
    - Cada actuación tiene su expresión y su mirada (`ACT_FACE`). La cara pasa de una a otra deslizándose; las sílabas abren y dan forma a la boca encima de la expresión.
    - Gira en falso 3D, parpadea y los ojos dan pequeños saltos para no quedarse quietos;
  - **mira al jugador:** en los versos que le canta a Tick ("kid", "little ticker", "you"…) el director le hace mirar a cámara y se inclina hacia ella; el guiño, el saludo y la mirada amenazante también van a cámara;
  - **el bigote** (imagen) va pegado a la cara y aletea al cantar;
  - **el sombrero** (imagen) va sobre un muelle: bota en cada beat, salta con el silbato y lo levanta la mano al saludar;
  - **los brazos** son mangueras por código con los guantes dibujados al final; la mano viaja a cada gesto sobre un muelle con un poco de rebote. El hombro está junto a la cara, el brazo tiene un alcance máximo, no se sale de pantalla, el codo se dobla hacia fuera y, si el brazo cruzara la cara, pasa por detrás de la cabeza.
- **Revisión por fotogramas:** antes de cada avance grande se genera una hoja de fotogramas (expresiones y gestos) para revisarla.
- Las 23 actuaciones, el director y la sincronía labial son los mismos que en el dibujo por código. El Smokestack amable del Bijou sigue dibujado por código.
- Se probó antes una hoja de 10 poses cambiando de imagen: se veía falso, porque faltan los dibujos intermedios. La marioneta lo sustituye.
- **Siguiente paso:** el dibujo definitivo de un dibujante (las mismas piezas, en alta resolución) y, si hace falta, piezas extra de la cara.

---

## 9. Música y canciones

### 9.1 Principios
- Sonido **antiguo** (de grabación de los años 30: algo de crepitar de vinilo y un ecualizador "de radio"), variando de género en cada jefe.
- **Canciones en inglés.**
- La palabra del peligro cae en un **tiempo fuerte**, y se anuncia **1–2 beats antes** en la letra.
- **Tono:** música animada y letra con fondo triste. Cada canción habla, de forma juguetona, del tema de su jefe (despedidas, soledad, oportunidades perdidas…) y del miedo a que su película acabe.
- Cada canción incluye al menos un **solo de silencio** (idea 9): unos compases en los que la banda calla y los peligros siguen.

### 9.2 Flujo de trabajo
1. **Diseño conjunto:** para cada jefe escribimos un *brief* con el BPM, la estructura por compases y la lista de peligros, y a cada peligro le corresponde una línea de la letra.
2. **Música provisional:** mientras tanto, el juego usa una pista instrumental generada por código con el **mismo BPM y estructura**, para poder diseñar y probar ya.
3. **Canción final:** la crea el autor siguiendo el *brief*.
4. **Sincronización:** se deja la canción (y la letra en `lyrics.txt`, si la hay) en `public/audio/<jefe>/` y se ejecuta `npm run audio -- <jefe>`. Si el nivel no existe, se crea; si no hay letra, se escribe un borrador con lo que oye Whisper. El script calcula el tempo, el beat 0 y el momento de cada palabra, y los escribe en el JSON del nivel. Los peligros **anclados a una palabra** (§11.4) se recolocan solos. El informe marca las palabras dudosas para revisarlas.
5. **Ajuste:** se juega, se revisan los avisos de `npm run check` y se retocan los eventos (más adelante, con el editor de ritmo).

### 9.3 Requisitos técnicos de la canción entregada
- **BPM constante** (o un mapa de tempos indicado explícitamente).
- Formato **OGG** (y MP3 como alternativa), 44.1 kHz.
- **Stems opcionales:** `drums`, `bass`, `music`, `vocals`. Permiten la música adaptativa: quitar o añadir capas según cómo vaya el jugador.
- **Líneas alternativas opcionales** (burla / nervios) como clips de voz sueltos.
- Duración aproximada: Chase de 2 a 3 min; Duel con fases en bucle de 30 a 60 s cada una.

### 9.4 Plantilla de *brief* de canción
```
Boss: Old Smokestack
Level type: chase
BPM: 132   Time signature: 4/4   Key: (libre)
Style: ragtime / train swing, 1930s recording feel
Structure (bars): intro 4 | verse A 16 | chorus 8 | verse B 16 | chorus 8 | bridge 8 | final chorus 16 | outro 4
Hazards in lyrics:
  - bar 9, beat 1: "...if a boxcar came loose"  -> boxcar falls (telegraph 2 beats)
  - ...
Taunt lines (optional): 2-3 short lines
Nervous lines (optional): 2-3 short lines
```

---

## 10. Tecnología

- **Motor:** Phaser 3 + TypeScript + Vite.
- **Publicación:** web estática (itch.io / GitHub Pages / Netlify).
- **Entrada:** teclado y mando (Gamepad API).
- **Resolución base:** 1280×720 (16:9), escalada al tamaño de la ventana.

### 10.1 Reloj de ritmo ("Conductor")
- La fuente de verdad es el reloj de audio (`AudioContext.currentTime`), nunca el *frame time*.
- Convierte segundos en beats según el BPM o el mapa de tempos y el `offset` de la canción.
- **Calibración de latencia** (`CalibrateScene`, opción **CALIBRATE** del título), a 100 BPM con clic de metrónomo:
  1. **Imagen y sonido:** una pelotita bota en cada clic. Con `←/→` (±5 ms; `Shift` para ±1 ms; `0` vuelve al valor de `game.json`) se retrasa o adelanta la imagen hasta que el bote coincide con el clic. Resultado: `audioOffsetMs`.
  2. **Teclas:** sin nada en pantalla que marque el ritmo, se pulsa saltar en cada clic (4 de cuenta atrás + 16 pulsaciones). Se descartan las pulsaciones a más de 220 ms de un clic; se toma la mediana y la media de las cercanas (±80 ms). Se mide exactamente igual que el juicio de "a tiempo" de la partida. Resultado: `inputOffsetMs`, con un indicador de regularidad.
  - `Enter` guarda · `R` repite las pulsaciones · `Retroceso` vuelve al paso 1 · `Esc` sale sin guardar.
- La calibración se guarda **en el navegador** (`localStorage`, clave `timesend.calibration.v1`) y se **suma** a los valores de `game.json`. Así el JSON sigue siendo la base común y cada ordenador guarda solo su ajuste. El título muestra los valores efectivos.
- Las pulsaciones de teclado se fechan con la marca de tiempo del propio evento y no con el fotograma en que Phaser las procesa (antes podían llegar hasta 16 ms tarde).

### 10.2 Editor de ritmo (herramienta interna)
- Reproduce la canción con metrónomo y una línea de tiempo en beats.
- Permite marcar eventos pulsando teclas mientras suena, moverlos, borrarlos y cuantizarlos a la cuadrícula (1/1, 1/2, 1/4).
- Exporta e importa el JSON del nivel.

### 10.3 Estructura de carpetas
```
cartoon-rhythm-game/
  MAIN.md                       este documento
  docs/songs/                   briefs de canciones
  index.html · package.json · vite.config.ts · tsconfig.json
  src/
    main.ts                     configuración de Phaser
    core/       Conductor.ts (reloj de ritmo), Input.ts (teclado + mando),
                Calibration.ts (calibración guardada en el navegador),
                lyrics.ts, anchors.ts (eventos anclados a palabras),
                timing.ts (cuándo aparece cada peligro), levelCheck.ts (comprobador),
                validate.ts (validación de JSON), types.ts, Game.ts
    audio/      AudioEngine.ts (cadena "vintage"), Synth.ts (instrumentos + SFX),
                Songs.ts (archivo real o banda provisional), chords.ts, Sfx.ts
    entities/   Player.ts (Tick), Smokestack.ts (jefe), hazards.ts (peligros)
    rig/        Ink.ts (trazo de tinta, extremidades de manguera, line boil)
    fx/         FilmPipeline.ts (shader de película), Textures.ts (texturas por código)
    world/      Scenery.ts (el viaje: escenarios, hora del día, túneles), sceneSets.ts
                (escenarios y cielo, sin Phaser), SceneryArt.ts (dibujos del decorado),
                Track.ts (vías y huecos), Solids.ts,
                TileMap.ts (mapas ASCII de los niveles de plataformas)
    hub/        HubLayout.ts (plano del Bijou y sus objetos), HubArt.ts (dibujo fijo),
                HubMusic.ts (el órgano que gana instrumentos)
    ui/         LyricsUI.ts (pelotita), Hud.ts, Cards.ts (intertítulos), Menu.ts
    scenes/     Boot, Error, Splash, Title, TitleCard, Chase, Calibrate,
                Bijou (la sala central), Platform (niveles entre jefes), Minigame,
                Intertitle, MenuScenes (Resume, Slot, Programme, Options)
    core/       … Save.ts (partidas y ajustes), flow.ts (entrar y salir de niveles),
                mapCheck.ts (¿se puede terminar el mapa?)
  public/
    data/config/   game.json, difficulty.json, controls.json
    data/levels/   smokestack.json
    audio/smokestack/   song.mp3 + lyrics.txt (letra para sync_song.py)
  scripts/audio.ts              npm run audio -- <jefe>
  scripts/check-levels.ts       npm run check
  tests/                        npm test (vitest)
  tools/song-analysis/          sync_song.py (+ sus pruebas)
  .github/workflows/ci.yml      compila, prueba y comprueba en cada push
```

---

## 11. Configuración por JSON (editable por el autor)

Todo lo que hay en `public/data/` se puede editar con cualquier editor de texto. Para ver los cambios basta con **recargar la página (F5)**. Si un JSON tiene un error, el juego muestra una pantalla que indica **qué archivo y qué campo** fallan.

### 11.1 `config/game.json`: ajustes globales
| Campo | Qué hace |
|---|---|
| `audioOffsetMs` | Compensa el retraso del audio. Si notas que los golpes llegan **antes** que la música, súbelo (prueba con 30, 60…). Se le suma lo medido en **CALIBRATE** |
| `inputOffsetMs` | Compensa el retraso del teclado o el mando al juzgar "a tiempo". Se le suma lo medido en **CALIBRATE** |
| `defaultDifficulty` | `"normal"` o `"hard"` |
| `masterVolume` / `musicVolume` / `sfxVolume` | De 0 a 1 |
| `vintageAudio` | `true` añade crepitar de vinilo |
| `debug` | `true` muestra el panel de depuración siempre |
| `levels` | Lista de niveles que se cargan |
| `film.grain/scratches/vignette/weave/flicker` | Intensidad de cada efecto de película (0 = nada, 1 = normal, hasta 3) |
| `player.*` | Física de Tick: velocidad, gravedad, salto, dash, invulnerabilidad… |

### 11.2 `config/difficulty.json`: dificultades
Puedes añadir dificultades nuevas copiando un bloque y cambiándole el nombre.
| Campo | Qué hace |
|---|---|
| `label` | Texto que se muestra en el menú |
| `playerHits` | Golpes que aguanta Tick |
| `hitWindowMs.perfect` / `.good` | Margen en ms para que un salto o dash cuente como **PERFECT!** o **GOOD** |
| `onBeatJumpMultiplier` | Cuánto más alto saltas si lo haces a tiempo |
| `onBeatDashBonusMs` | Invulnerabilidad extra del dash a tiempo |
| `telegraphBeats` | Beats de aviso por defecto de los objetos que caen y las embestidas |
| `hazardSpeedMultiplier` | Velocidad de las ondas y los anillos de humo (>1 = menos tiempo para reaccionar) |
| `bossLungeMultiplier` | Distancia de las embestidas |

### 11.3 `config/controls.json`: controles
Lista de teclas por acción (nombres de tecla de Phaser: `LEFT`, `A`, `SPACE`, `SHIFT`, `Z`, `ENTER`, `ESC`…). El mando funciona automáticamente: botón A para saltar, B o RB para el dash y Start para pausar.

### 11.4 `levels/<nivel>.json`: un nivel
```json
{
  "id": "smokestack",
  "title": "FULL STEAM AHEAD",          // título del corto (cartel)
  "subtitle": "Old Smokestack",         // nombre del jefe
  "type": "chase",
  "era": "bw1928",                      // bw1928 | sepia1930 | twoStrip1932 | full1935
  "song": {
    "file": "audio/smokestack/song.ogg",// si no existe → banda provisional
    "offsetMs": 0,                      // ms del archivo en los que cae el beat 0
    "beatsPerBar": 4,
    "tempoMap": [{ "beat": 0, "bpm": 132 }],
    "lengthBeats": 288                  // al llegar aquí: ¡victoria!
  },
  "chase": {
    "pixelsPerBeat": 110,               // velocidad de la cámara
    "anchorX": 440,                     // X de pantalla donde se espera a Tick
    "bossFrontX": 250,                  // X de pantalla del morro del jefe
    "gapLeadPx": 40,                    // los huecos empiezan un poco después del ancla
    "autoRun": true                     // Tick corre solo; ←/→ frenan o aceleran
  },
  "scenery": {                          // opcional: el viaje (§8.2b)
    "stages": [                         // escenarios, en orden
      { "beat": 0, "set": "dusk" },
      { "beat": 96, "set": "town" },
      { "beat": 274, "set": "gorge", "dissolve": 0 }   // dissolve: beats del fundido (8; 0 = de golpe)
    ],
    "hours": [[0, 16.5], [96, 18.0], [256, 24], [341, 30.6]],  // [beat, hora]; después de medianoche se sigue contando: 30 = las 6 de la mañana
    "tunnel": "brick",                  // los eventos tunnel son túneles de verdad
    "nightDark": 0.45                   // cuánto se oscurece la imagen de noche (0-0.9)
  },
  "lyrics": [ ... ],
  "events": [ ... ],
  "placeholderMusic": { ... }
}
```
*(En el JSON real no se pueden escribir comentarios `//`; aquí solo sirven para explicar.)*

Escenarios disponibles (`set`): `dusk` (campos secos), `town` (pueblo fantasma), `graveyard` (cementerio de relojes), `pines` (bosque y montaña), `gorge` (desfiladero). Sin `scenery`, el nivel usa `dusk` a las cinco de la tarde.

**Letra (`lyrics`)**: una entrada por frase.
```json
{ "beat": 56, "text": "if a ^BOXCAR came a-tumblin' down", "at": [0, 0.5, 1, 2, 2.5, 3] }
```
- `beat`: beat en el que empieza la frase.
- `text`: las palabras. Si una empieza por `^`, es **gritada** (más grande y con golpe de banda).
- `at`: beat de cada palabra, relativo al inicio de la frase. Debe haber tantos números como palabras. Si se omite, las palabras se reparten solas en `length` beats (6 por defecto).

**Eventos (`events`)**: todos llevan `type` y `beat`. Opcionales en todos: `"only": ["hard"]` (solo aparece en esas dificultades) y `"comment"` (una nota tuya, el juego la ignora).

**Eventos anclados a una palabra.** En lugar de `beat`, un evento puede llevar `anchor` (y entonces no lleva `beat`):
```json
{ "type": "drop", "anchor": "BOXCAR", "afterBeats": 4, "snap": 1, "object": "boxcar", "x": "player" }
```
- `anchor`: una palabra de la letra, sin importar mayúsculas ni signos. Si se canta varias veces, `#n` indica cuál: `"TOOT#3"` es el tercer TOOT de la canción.
- `afterBeats`: beats después de la palabra (por defecto 0; puede ser negativo).
- `snap`: redondea el resultado a esa cuadrícula (`1` = al beat entero más cercano, `0.5` = a la corchea, `0.25` = a la semicorchea). Sin `snap`, cae justo en `palabra + afterBeats`.
- Así, si se vuelve a sincronizar la canción (o se regenera en Suno), el peligro sigue a su palabra. Conviene anclar todo lo que la letra anuncia y dejar con `beat` fijo lo que va con la música (huecos, ritmos de piedras…).
- En Smokestack: las ondas del silbato caen 2 beats después de cada TOOT, los objetos que caen 4 beats después de su palabra (BOXCAR, TRUNK, PIANO) y las palabras-plataforma en su propia palabra.

| `type` | Campos | Qué hace |
|---|---|---|
| `gap` | `lengthBeats` | Hueco en la vía. Tick llega al borde en `beat` si va a la altura del ancla → **salta en ese beat** |
| `drop` | `object` (`boxcar`, `anvil`, `piano`, `trunk`), `x` (`"player"` o X de pantalla), `telegraphBeats` | El objeto cuelga arriba, una sombra marca dónde caerá y **aterriza exactamente en `beat`**. Después se queda en la vía como obstáculo |
| `lyricObject` | `word`, `x` (X de pantalla, 760 por defecto), `height` (px sobre el suelo, 120 por defecto; 0 = a ras de vía), `lifeBeats` | Una palabra cantada cae del cielo y se convierte en **plataforma** en `beat`. Desaparece tras `lifeBeats` |
| `groundWave` | `travelBeats` (2) | Onda del silbato que sale del jefe y **llega al ancla en `beat`**. Hay que saltarla |
| `coal` | `count` (3), `spacingBeats` (1), `landX` (1020), `hopPx` (60) | Carbón vivo: la chimenea lo lanza, aterriza en `beat` y luego salta hacia Tick en cada beat |
| `smokeRing` | `x` (`"player"` o X), `travelBeats` (2) | Anillo de humo lanzado en parábola que aterriza en `beat` |
| `bossLunge` | `telegraphBeats`, `distance` (230) | El jefe coge carrerilla y **embiste**, con el pico en `beat`. Hay que ir por delante |
| `tunnel` | `lengthBeats` | Oscuridad: solo se ven Tick y el faro del jefe. La música suena apagada. Con `"scenery": { "tunnel": "brick" }` es además un túnel de verdad, con portales y paredes |
| `sign` | `text`, `x` (1100) | Cartel de madera en la vía |
| `bossFall` | `crashBeat` (por defecto `beat` + 4) | Gag final: el jefe sigue corriendo en el aire sobre el abismo, se da cuenta, dice adiós con la mano y se estrella en `crashBeat` |
| `shake` | `intensity` (0.01), `durationBeats` (1) | Sacudida de cámara |
| `cue` | — | Punto de control: al perder se puede rebobinar al último que pasaste (§6.3) |
| `silence` | `lengthBeats` | Solo de silencio: la banda calla durante `lengthBeats` y solo el tic-tac y los peligros marcan el beat (idea 9) |
| `ticketCheck` | `count` (4), `spacingBeats` (2) | "Tickets, please": el tren lanza un billete que el viento deja revoloteando sobre Tick. Cada salto a tempo en `beat`, `beat`+spacing… le pica un agujero con la corona. Con un billete válido el tren se queda atrás unos compases; al sellarlo, el viento se lo lleva |
| `holePunch` | `lengthBeats` (1), `biteBeats` (1.5) | Unas tenazas de picar billetes gigantes muerden la vía `biteBeats` antes de que Tick llegue en `beat`: un hueco que aparece de repente |
| `crossing` | `count`, `spacingBeats` (2) | Paso a nivel: la barrera baja con la campana y está abajo cuando Tick llega en `beat` (y cada `spacingBeats`). Hay que saltarla; el tren la hace astillas |
| `cuckoos` | `count`, `spacingBeats` (2) | Relojes de cuco en postes: el pájaro sale con un muelle a la vía en `beat`. Hay que saltarlo |
| `pendulum` | — | El fantasma de un reloj de pie balancea el péndulo como un metrónomo; la bola pasa por el sitio de Tick justo después de `beat`. Hay que saltar en el beat |
| `trackSwitch` | `lengthBeats` (12) | Cambio de agujas: una palanca junto a la vía; el tren sale de la pantalla hacia atrás, reaparece por la vía del fondo (allí no puede atrapar a Tick) y al final sale otra vez y regresa por la principal |
| `waterStop` | `lengthBeats` (8) | El tren se para a beber en un depósito de agua y se queda atrás; el cuadro se oscurece mientras tanto. Vuelve con un silbido al acabar. Pensado para un `silence` |
| `unwindKey` | `lengthBeats` (6), `drainPerBeat` (0.07) | El brazo del tren gira una llave en la corona de Tick: la cuerda baja `drainPerBeat` más por beat |
| `redSignal` | `holdSec` (2.4) | Señal de vía delante de Tick: en `beat` cae a peligro y la canción se para (un calderón) `holdSec` segundos; el tren frena justo detrás. Moverse durante la parada es un golpe |
| `timeStop` | `need` (4) | Premio en la embestida que culmina en `beat`: con una racha de `need` saltos a tiempo, Tick para el tiempo un compás y la embestida se anula |
| `tunnelListen` | `listen` (lista de beats), `windowBeats` (0.9) | En la oscuridad el tren escucha: en cada beat de `listen` no se puede saltar ni hacer dash. El faro barre como un reflector |
| `pianoKeys` | `lengthBeats`, `presses` (lista de beats) | Un teclado de piano sale de un hueco desde `beat`: las teclas son el suelo y en cada beat de `presses` se hunde la que Tick alcanza (hay que saltarla). Lleva debajo un `gap` del mismo largo |
| `roofRun` | `count` (4), `carBeats` (2), `couplingBeats` (1), `speed` (0.3) | Vagones desbocados delante: Tick sube al primero en `beat` y salta cada enganche; los saltos caen en `beat` + i·(carBeats + couplingBeats) − couplingBeats |
| `ghostWatches` | `count` (5), `bridgeBeat` (321) | Relojes fantasma que siguen a Tick; cada golpe espanta a uno. Los que quedan en `bridgeBeat` se vuelven escalones entre las palabras-plataforma que caen en los 14 beats siguientes |

**Para los eventos (código):** un evento puede cambiar la velocidad de la canción con `ctx.setTempo(r)`: 1 es normal y 0 la congela, junto con el beat y la cámara (la cámara va tan rápido como suena la canción). También puede mover el haz del faro (`mods.beam`) y dejar que el tren se pegue a Tick sin atraparle (`mods.noCatch`). El jefe tiene `lungeCancelled` para anular una embestida.

**Empezar desde una marca (§6.3) o con `?beat=`:** se crean también los eventos que deberían haber aparecido un poco antes y aún no han terminado (`beat` + `lengthBeats` por delante), así los decorados grandes llegan igual. Los relojes fantasma acompañan a Tick hasta el puente aunque se empiece después de que salgan del cementerio.

### 11.5 Comprobador de niveles (`npm run check`)
Revisa cada nivel sin cambiarlo. Con `?debug=1`, el mismo informe sale en la consola del navegador.
- **Errores** (el nivel está roto):
  - eventos fuera de la canción;
  - huecos imposibles de saltar incluso manteniendo →;
  - anclajes a palabras que no están en la letra.
- **Avisos** (probablemente injusto o un descuido):
  - **Aviso previo:** menos de 600 ms entre que aparece un peligro y golpea (vagón, onda, anillo de humo, embestida), en cada dificultad.
  - **Reacciones solapadas:** dos peligros que piden reaccionar a menos de 300 ms el uno del otro.
  - **Huecos exigentes:** un salto normal no basta y hay que mantener →. El cálculo usa la física de `game.json` y la velocidad de la cámara.
  - **Objeto no anunciado:** cae un objeto cuyo nombre no se canta en los 8 beats anteriores.
  - **Palabra no cantada:** cae una palabra-plataforma que no se canta en los 2 beats de alrededor.
  - **Fuera del compás:** un peligro que no cae en la cuadrícula de medio beat.
- Los huecos cruzados sobre palabras-plataforma (el abismo final) no se juzgan como salto normal.
- Aviso actual de Smokestack: la cuarta piedra "NO!" del abismo (beat 331.75) cae más de 2 beats después del último "no" cantado.

### 11.6 `levels/<id>.json` de tipo `platform`: niveles entre jefes
Se dibujan como un **mapa ASCII**: una cadena por fila de casillas de 40 px (al menos 18 filas, que es una pantalla; todas del mismo ancho).

| Carácter | Qué es |
|---|---|
| `#` | Bloque sólido |
| `=` | Tablón (se atraviesa saltando desde abajo) |
| `a` / `b` | Tablones al ritmo: el grupo A está en los tiempos 1–2 de cada compás y el B en el 3–4. Parpadean medio beat antes de desaparecer |
| `M` / `V` | Plataforma de 3 casillas que va y viene, en horizontal o en vertical (4 casillas en 8 beats) |
| `^` | Pinchos |
| `S` | Pisón "1 TON": cae en cada beat par y tiembla antes |
| `B` | Saco de arena: cae en el primer tiempo de cada compás |
| `*` | Fotograma |
| `C` | Marca de cambio de bobina (punto de control) |
| `T` | Muestra el siguiente texto de `texts` (titulares, intertítulos) |
| `W` | Plataforma-palabra: la siguiente palabra ^GRITADA de la letra (sing-along) |
| `O` | Objeto perdido (`lostObject`) |
| `R` | La bobina fugitiva (serial) |
| `P` / `E` | Salida de Tick / meta |

**Campos:**
- **Identidad:** `id`, `kind` (`newsreel`, `serial`, `singalong` o `memory`), `title`, `subtitle` y `era`.
- **Música:** `music { bpm, beatsPerBar, voice, placeholder }`, con la banda provisional y, si `voice` es true, la voz que canta la letra.
- **Opcionales:**
  - `autoscroll`: px por beat; el noticiario usa 100;
  - `lyrics`: para el sing-along;
  - `texts`;
  - `intro` y `outro`: tarjetas de cine mudo antes y después;
  - `lostObject { id, name, text }`;
  - `wordLifeBeats`.
- **Comprobación:** `npm run check` valida el mapa y comprueba con la física real de Tick que la meta, los fotogramas, los puntos de control y el objeto perdido se pueden alcanzar.
- **Duelos** (`src/core/duelCheck.ts`): cada evento es de un tipo conocido y cae dentro de su sección, con opciones válidas (`from`, `to`, `up`, `dir`, `out`), y `encoreFrom` apunta a una sección que existe. Avisa si una fase no tiene nada que devolver.

### 11.7 `story.json`: los capítulos
- **Generales:** `secondsPerBoss` (segundos que avanza el reloj por cada jefe liberado: 7), `intro` (las tarjetas de NEW GAME) y `previously` (el resumen al volver tras más de 3 días; admite `{frames}` y `{friends}`).
- **`chapters[]`, uno por jefe:**
  - `feature`: el nivel del jefe (una persecución de `game.json` → `levels`, o un duelo: `data/levels/<id>.json` con `"type": "duel"`, que se carga solo);
  - `entry` (opcional): por dónde se entra al jefe. `"screen"` (por defecto) es la pantalla, con la bobina empalmada y enhebrada; `"lostfound"` es la caja de música de objetos perdidos, abierta desde el principio del capítulo;
  - `framesNeeded`;
  - `nowShowing` y `comingSoon`: los textos de la marquesina;
  - `interludes`: los niveles de plataformas;
  - `minigameFrames`;
  - `organGift`: el instrumento que regala al órgano;
  - `endCards`.

**Banda provisional (`placeholderMusic`)**: `key` (tonalidad, p. ej. `"G"`), `swing` (0.5 = sin swing, 0.62 = swing de jazz) y `sections`: lista de `{ name, bars, chords, intensity (1–3), train (true = percusión de tren), mood ("dark" = apagado) }`. Los acordes van en números romanos (`I`, `ii`, `IV`, `V7`, `vi`, `VI7`, `bVII`…), uno por compás.


### 11.8 Probar un jefe: skills y agentes
Cada vez que se avanza en un jefe se prueba entero, con las herramientas de `tools/playtest/` y unas skills y agentes del proyecto (en `.claude/`, que se guardan en el repositorio).
- **`tools/playtest/duel.cjs`:** juega un duelo en un navegador real con un reloj virtual (rápido y siempre igual) y un piloto automático, y da un informe en JSON: resultado, fase alcanzada, progreso, golpes (qué, dónde y cuándo), muertes y errores de la página.
  - **Modos:** `perfect` (todo en el beat), `human` (±35 ms, 5 % de fallos), `sloppy` (±70 ms, 15 %) y `events` (una captura de cada tipo de ataque, aviso y golpe, para revisarlas).
  - **Opciones:** `--phase` empieza en otra vuelta, `--seed` repite una partida, `--retry` sigue tras morir y `--out` guarda capturas.
- **`tools/playtest/sheet.py`:** junta capturas en una hoja con etiquetas para revisarlas de un vistazo.
- **Skills** (`.claude/skills/`):
  - **`boss-playtest`:** la dificultad, medida contra el listón de los jefes implacables.
  - **`boss-visual-review`:** capturas de cada ataque y de las poses, revisadas con visión: avisos, legibilidad, textos que se pisan, que el personaje sea fiel a su hoja, movimiento (nada quieto que deba moverse) y estilo de los 30.
  - **`boss-check`:** la pasada completa. Comprobaciones, pruebas y luego los dos agentes en paralelo, con un veredicto conjunto.
- **Agentes** (`.claude/agents/`): `boss-difficulty-tester` y `boss-visual-reviewer`, que siguen esas skills.
- **Pendiente:** las persecuciones (Old Smokestack) aún no tienen piloto automático; se prueban con `npm run check` y la revisión visual.

---

## 12. Hoja de ruta

| Fase | Contenido | Estado |
|------|-----------|--------|
| 0 | Diseño (este documento) | ✅ |
| 1 | Base: Vite + Phaser + TypeScript, Conductor, JSON validado, Tick, shader de película, banda provisional | ✅ |
| 2 | Nivel **Chase**: Old Smokestack con pelotita, palabras-plataforma, mundo que baila, túnel y gag final | ✅ primera versión, en pulido |
| 3 | Canción definitiva del autor + sincronización | ✅ *End of the Line* sincronizada; falta el ajuste fino jugando |
| 4 | Calibración de latencia en el menú y editor de ritmo | ✅ calibración · ⏳ editor de ritmo |
| 4b | Herramientas: sincronización en un comando, eventos anclados a palabras, comprobador de niveles, pruebas y CI | ✅ |
| 5 | Reacciones del jefe con voz (burlas y nervios), stems y música adaptativa | ⏳ |
| 5b | Mecánicas del tema en Smokestack: solos de silencio, la cuerda del reloj y el fantasma del intento anterior | ✅ |
| 5c | Guardado y vuelta rápida (§6.3): 3 partidas, CONTINUE, *Resume*, PROGRAMME, OPTIONS, puntos de control, *Rehearsal* y *"Previously at the Bijou…"* | ✅ |
| 6 | Nivel **Duel**: Miss Pirouette (fases = vueltas de llave), disparo y devolución a tiempo | ⏳ |
| 7 | La sala central, el Bijou (§6.1): zonas, ritual del proyector, fotogramas, órgano, sala que se llena, estaciones, objetos perdidos, esfera de las 11:59 | ✅ capítulo 1 (cabina, vigas, sala y vestíbulo; el sótano y el tejado, como adelanto) |
| 7b | Niveles entre jefes (§6.2): noticiario, serial, corto para cantar, recuerdos, recorridos por el edificio, cuarto de revelado y bobina fugitiva | ✅ capítulo 1 (el cuarto de revelado llega con el primer cambio de época) |
| 8 | Nivel **Last Call**: Mister Too-Late (oportunidades únicas) | ⏳ |
| 9+ | Resto de jefes, final en silencio, encore, arte aportado por el autor y publicación | ⏳ |

---

## 13. Decisiones tomadas

- Demo primero; proyecto personal que se publicará.
- Canciones y textos del juego en **inglés**.
- Primero en ordenador (teclado y mando).
- Disparo o devolución de objetos según el nivel; lo importante es **pulsar al ritmo**.
- Movimiento libre y peligros al ritmo.
- Dificultad normal exigente, **muy configurable por JSON**.
- 2D con distintas vistas según el tipo de nivel (persecución lateral, torre vertical, arena…).
- Un solo jugador.
- Arte: para la demo todo por código; más adelante, mezcla con imágenes del autor.
- Progresión de color aprobada.
- Las canciones finales las crea el autor siguiendo un *brief* con BPM, estructura y peligros; mientras tanto suena la banda provisional.
- Sonido antiguo, variando el estilo en cada nivel.
- Protagonista: **Tick**, reloj de bolsillo con péndulo de metrónomo.
- **Tema: el tiempo, su paso y la soledad.** Historia = A + B + C (§3): el reloj del proyeccionista que ya no está, el último minuto antes de medianoche y villanos a los que se les da su final.
- Todas las ideas del tema (ideas 8–14) aprobadas.
- Estructura del juego aprobada: el cine como mundo central (§6.1), cada capítulo como una sesión de cine con niveles de plataformas entre jefes (§6.2) y guardado y vuelta rápida sin repetir nada (§6.3).
- Jefes (§7): Madame Gramola descartada; entran Miss Pirouette y Mister Too-Late (oportunidades perdidas). Se empieza **solo con Old Smokestack** hasta que esté pulido.
- Nombres de los jefes en inglés aprobados.
- Controles por defecto aprobados.
- Repositorio: `github.com/LCinder/Time-s-End`.

## 14. Preguntas abiertas
- Título definitivo del juego (provisional: *Time's End*, que ahora encaja con la medianoche de la historia).
- Nombre definitivo del proyeccionista (provisional: Elias).
- ¿Qué responde a Tick al final: un latido, Elias, o queda abierto?
- Orden exacto de los jefes 4–7 y si Lady Lullamoon y Sir Tear-Off entran en la historia principal o quedan como extras.
- Herramienta con la que el autor creará las canciones.
- En persecución: ¿mantener el auto-correr (`autoRun: true`) o que haya que mantener → pulsado?
