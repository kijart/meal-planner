<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<svelte:head>
	<title>Ayuda · Meal Planner</title>
</svelte:head>

<h1>Cómo usar el planificador</h1>

<p>
	El planificador propone las cenas y las comidas del fin de semana, organiza el batch cooking del
	domingo (y del miércoles si hace falta) y lleva el congelador. Las recetas, el calendario y la
	lista de la compra viven en Mealie.
</p>

<section class="card" aria-labelledby="help-nav">
	<h2 id="help-nav">Moverse por la aplicación</h2>
	<ul>
		<li>
			En el móvil, las pestañas están abajo: Semana, Sesiones, Congelador y Ajustes. En el ordenador
			forman la barra de arriba.
		</li>
		<li>
			El botón <strong>?</strong> abre esta ayuda desde cualquier página.
		</li>
		<li>
			Los botones indican cuándo están trabajando: se desactivan y muestran un círculo girando hasta
			que termina la acción.
		</li>
	</ul>
</section>

<section class="card" aria-labelledby="help-start">
	<h2 id="help-start">Una vez al principio: <a href={resolve('/settings')}>Ajustes</a></h2>
	<ul>
		<li>
			<strong>Familia:</strong> cada miembro con su factor de ración. Cuando los niños coman más, sube
			su número y las cantidades se recalculan.
		</li>
		<li>
			<strong>Reparto semanal:</strong> cuántas comidas de cada tipo (legumbre, pescado, huevo, carne)
			y qué huecos quedan libres. Debe sumar 9.
		</li>
		<li>
			<strong>Variedad:</strong> semanas sin repetir un plato, peso de las favoritas y día de la sesión
			entre semana.
		</li>
		<li>
			<strong>Recetas:</strong> qué deben cumplir todas las recetas (aptas para bebé, bajas en sal). Cuando
			ya no haya bebé en casa, desmarca «Aptas para bebé»: se usan todas las recetas y dejan de salir
			sus notas.
		</li>
		<li>
			<strong>Apariencia:</strong> tema automático (el del sistema), claro u oscuro. Se guarda en cada
			dispositivo.
		</li>
		<li>
			<strong>Contraseña:</strong> si el planner tiene contraseña, «Recordarme en este dispositivo» mantiene
			la sesión abierta unos meses. «Cerrar sesión» está al final de Ajustes.
		</li>
	</ul>
</section>

<section class="card" aria-labelledby="help-plan">
	<h2 id="help-plan">El fin de semana: <a href={resolve('/week')}>Semana</a></h2>
	<ol>
		<li>Ve a «Semana siguiente» y pulsa <strong>Generar semana</strong>.</li>
		<li>
			Pulsa el nombre de un plato para ver su ficha: la foto, cuándo se cocina, cuánto aguanta, la
			nota para el bebé, los botones <strong>Cambiar</strong> y <strong>Fijar</strong> y el enlace
			<strong>Abrir en Mealie</strong>.
		</li>
		<li>
			Si un plato no convence, pulsa el icono <strong>↻ Cambiar</strong>. Para conservar uno al
			volver a generar, pulsa el icono <strong>📌 Fijar</strong>.
		</li>
		<li>
			En el ordenador, el panel de resumen del lateral muestra el reparto de la semana por tipo de
			plato y las sesiones de cocina.
		</li>
		<li>
			Si avisa de que faltan recetas de un tipo, añade recetas en Mealie o ajusta el reparto en
			Ajustes.
		</li>
		<li>
			Pulsa <strong>Confirmar semana</strong>, fijo en la parte inferior en el móvil y en el panel
			lateral en el ordenador: el plan pasa al calendario de Mealie y se crean las listas de la
			compra de cada sesión.
		</li>
	</ol>
</section>

<section class="card" aria-labelledby="help-cook">
	<h2 id="help-cook">Antes de cocinar: <a href={resolve('/sessions')}>Sesiones</a></h2>
	<ul>
		<li>
			Qué cocinar en cada sesión, cuántas raciones, qué va al congelador y las notas para el bebé.
		</li>
		<li>La lista de ingredientes, para marcar lo que ya hay en casa.</li>
		<li>
			<strong>Cocinar doble para congelar</strong> en los platos que congelan bien. Después, vuelve a
			Semana y confirma de nuevo para que la lista de la compra lo incluya.
		</li>
	</ul>
</section>

<section class="card" aria-labelledby="help-daily">
	<h2 id="help-daily">Día a día</h2>
	<ul>
		<li>
			<a href={resolve('/freezer')}>Congelador</a>: lo que hay congelado. El planificador lo propone
			en semanas siguientes y descuenta las raciones cuando pasa el día en que se comen.
		</li>
		<li>
			Para cocinar, abre la receta en Mealie desde la ficha del plato. Su calendario se puede
			suscribir desde el móvil.
		</li>
		<li>
			<strong>Los cambios de la semana se hacen aquí</strong> y se vuelven a confirmar: lo que se edita
			directamente en Mealie se sobrescribe.
		</li>
	</ul>
</section>

<style>
	section {
		margin-block: var(--space);
	}

	h2 {
		margin-top: 0;
	}

	li + li {
		margin-top: 0.5rem;
	}
</style>
