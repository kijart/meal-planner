<script lang="ts">
	import { resolve } from '$app/paths';
	import Icon from '#lib/ui/Icon.svelte';
</script>

<h1>Cómo usar el planificador</h1>

<p>
	El planificador propone las comidas de la semana y, si se cocina en batch cooking, organiza las
	sesiones de cocina y lleva el congelador. Las recetas, el calendario y la lista de la compra viven
	en Mealie.
</p>

<details class="card">
	<summary><Icon name="help" size={20} /> Moverse por la aplicación</summary>
	<ul>
		<li>
			En el móvil, las pestañas están abajo: Semana, Sesiones, Congelador y Ajustes. En el ordenador
			forman la barra de arriba. Sesiones y Congelador solo aparecen con batch cooking.
		</li>
		<li>El botón <strong>?</strong> abre esta ayuda desde cualquier página.</li>
		<li>
			Los botones indican cuándo están trabajando: se desactivan y muestran un círculo girando hasta
			que termina la acción.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="phone" size={20} /> En el móvil</summary>
	<p>
		El planificador se puede instalar en la pantalla de inicio y abrir a pantalla completa desde su
		propio icono, como una aplicación. Se abre en el navegador y:
	</p>
	<ul>
		<li>
			<strong>iPhone y iPad (Safari):</strong> Compartir →
			<strong>Añadir a pantalla de inicio</strong>.
		</li>
		<li>
			<strong>Android (Chrome):</strong> menú ⋮ → <strong>Instalar aplicación</strong> (o
			<strong>Añadir a pantalla de inicio</strong>).
		</li>
		<li>
			<strong>Android (Firefox):</strong> menú ⋮ → <strong>Instalar</strong> (o
			<strong>Añadir a pantalla de inicio</strong>).
		</li>
	</ul>
	<p>
		En Android solo se instala como aplicación con HTTPS; con HTTP normal añade un acceso directo
		que se abre en una pestaña del navegador.
	</p>
</details>

<details class="card">
	<summary><Icon name="settings" size={20} /> Al principio: Ajustes</summary>
	<p>
		Cada sección de <a href={resolve('/settings')}>Ajustes</a> muestra un resumen; tócala para
		abrirla. Los cambios de la casa se guardan con <strong>Guardar configuración</strong>.
	</p>
	<ul>
		<li>
			<strong>Idioma:</strong> el idioma del planificador para toda la casa (español o inglés). También
			se usa en las notas y listas que se envían a Mealie.
		</li>
		<li>
			<strong>Familia:</strong> cuánto come cada persona (1 = un adulto, 0,5 = la mitad). Cuando los niños
			coman más, sube su número y las cantidades se recalculan.
		</li>
		<li>
			<strong>Reparto semanal:</strong> qué comidas y cenas se planifican, marcadas en la cuadrícula de
			la semana, y cuántas de cada tipo, con − y ＋. El reparto debe sumar las comidas marcadas.
		</li>
		<li>
			<strong>Días de cocina:</strong> la forma de cocinar y los días.
			<ul>
				<li>
					<strong>Día a día</strong>: cada plato se cocina el día que se come. Solo se elige el día
					en que empieza la semana. Las recetas no necesitan saber cuánto aguantan en nevera ni si
					se congelan.
				</li>
				<li>
					<strong>Batch cooking</strong>: el día de la sesión principal, que es cuando empieza la
					semana en el planificador, y el de la segunda sesión, o «Ninguna». Lo que se come el día
					de una sesión se cocina en esa sesión.
				</li>
			</ul>
			Se puede cambiar cuando se quiera: no se borra nada y las semanas ya planificadas siguen como estaban.
			La forma nueva se aplica al generar la semana.
		</li>
		<li>
			<strong>Variedad:</strong> semanas sin repetir un plato, cuánto preferir las favoritas (las que
			marca cualquiera de la casa en Mealie) y cuánto repetir un plato en la misma semana.
		</li>
		<li>
			<strong>Recetas:</strong> qué deben cumplir todas las recetas (aptas para bebé, bajas en sal). Cuando
			ya no haya bebé en casa, desmarca «Aptas para bebé»: se usan todas las recetas y dejan de salir
			sus notas.
		</li>
		<li>
			<strong>Etiquetas de Mealie:</strong> qué categoría de tu Mealie son los platos principales y qué
			etiqueta corresponde a cada tipo del reparto y a cada requisito. El planificador propone las que
			encuentra por nombre; si falta alguna, créala en Mealie y elígela aquí. Semana avisa cuando falta
			una que hace falta.
		</li>
		<li>
			<strong>Apariencia:</strong> tema automático, claro u oscuro, guardado en cada dispositivo.
		</li>
		<li>
			<strong>Borrar datos:</strong> para empezar de cero. Se elige qué borrar (semanas, congelador o
			configuración) y antes de hacerlo se muestra cuánto se va a borrar. Al borrar las semanas también
			se borra de Mealie el menú y las listas de la compra que creó el planner. No se puede deshacer.
		</li>
		<li>
			<strong>Sesión:</strong> si el planner tiene contraseña, «Recordarme en este dispositivo» mantiene
			la sesión abierta unos meses. En la última sección están «Cerrar sesión» y «Cerrar sesión en los
			demás dispositivos», útil si se pierde un móvil.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="external" size={20} /> Preparar una receta en Mealie</summary>
	<ul>
		<li>
			Siempre: la categoría de plato principal, una etiqueta de tipo (legumbre, pescado…) y las
			raciones. Las etiquetas que valen para cada cosa se eligen en Ajustes → Etiquetas de Mealie.
		</li>
		<li>
			Si la casa marca requisitos en Ajustes → Recetas (apta para bebé, baja en sal), la receta
			necesita esas etiquetas para salir.
		</li>
		<li>
			Solo para batch cooking, en los «extras» de la receta: <code>fridge_days</code> (días en
			nevera) y <code>freezable</code> (<code>true</code> o <code>false</code>). Opcionales:
			<code>freezer_months</code> y <code>toddler_notes</code> (nota para el bebé).
		</li>
		<li>
			Si a una receta le falta algo, Semana avisa «N recetas no se pueden usar» y dice qué falta en
			cada una, con un enlace para completarla en Mealie.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="week" size={20} /> El fin de semana: Semana</summary>
	<ol>
		<li>
			Ve a «Semana siguiente» en <a href={resolve('/week')}>Semana</a> y pulsa
			<strong>Generar semana</strong>.
		</li>
		<li>
			Pulsa el nombre de un plato para ver su ficha: la foto, cuándo se cocina, cuánto aguanta, la
			nota para el bebé y el enlace <strong>Abrir en Mealie</strong>.
		</li>
		<li>
			Si un plato no convence, pulsa <strong>↻ Cambiar</strong>. Para conservarlo al volver a
			generar, pulsa <strong>📌 Fijar</strong>.
		</li>
		<li>
			Si avisa de que faltan recetas de un tipo, añade recetas en Mealie o revisa Recetas y el
			reparto en Ajustes.
		</li>
		<li>
			Si aparece «recetas no se pueden usar», a esas recetas les falta información en Mealie:
			ábrelas desde el aviso y complétala.
		</li>
		<li>
			Pulsa <strong>Confirmar semana</strong>: el plan pasa al calendario de Mealie y se crean las
			listas de la compra de cada sesión.
		</li>
	</ol>
</details>

<details class="card">
	<summary><Icon name="sessions" size={20} /> Antes de cocinar: Sesiones</summary>
	<p>Solo con batch cooking.</p>
	<ul>
		<li>
			En <a href={resolve('/sessions')}>Sesiones</a>, cada sesión tiene dos pestañas en el móvil:
			<strong>Qué cocinar</strong> e <strong>Ingredientes</strong>. En el ordenador se ven las dos a
			la vez.
		</li>
		<li>
			Cada plato dice cuántas raciones hacer, qué días se come y qué congelar. La nota del bebé va
			aparte, marcada con 👶.
		</li>
		<li>
			Los ingredientes van por plato, con cantidades redondeadas. Marca lo que ya hay en casa: el
			contador lo suma.
		</li>
		<li>
			El interruptor <strong>Cocinar doble para congelar</strong> está en los platos que congelan bien.
			Después, vuelve a Semana y confirma de nuevo para que la lista de la compra lo incluya.
		</li>
	</ul>
</details>

<details class="card">
	<summary><Icon name="freezer" size={20} /> Congelador y día a día</summary>
	<p>El congelador es para batch cooking: cocinando día a día, la planificación no lo usa.</p>
	<ul>
		<li>
			<a href={resolve('/freezer')}>Congelador</a> muestra primero lo que caduca antes. Cambia las
			raciones con − y ＋, y añade platos con <strong>Añadir al congelador</strong>.
		</li>
		<li>
			El planificador propone lo congelado en semanas siguientes y descuenta las raciones cuando
			pasa el día en que se comen.
		</li>
		<li>
			<strong>Los cambios de la semana se hacen aquí</strong> y se vuelven a confirmar: lo que se edita
			directamente en Mealie se sobrescribe.
		</li>
	</ul>
</details>
