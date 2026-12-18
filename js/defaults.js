/**
 * Configuración inicial, plantillas de ciclos escolares y misiones navideñas graciosas.
 */

export const SCHOOL_PRESETS = {
  infantil_primaria: {
    label: 'Infantil y Primaria',
    cycles: [
      { id: 'infantil', name: 'Infantil', emoji: '🧸', color: '#E11D48' },
      { id: 'primaria-1', name: '1.º Ciclo Primaria', emoji: '✏️', color: '#D97706' },
      { id: 'primaria-2', name: '2.º Ciclo Primaria', emoji: '📚', color: '#059669' },
      { id: 'primaria-3', name: '3.º Ciclo Primaria', emoji: '🚀', color: '#2563EB' },
      { id: 'especialistas', name: 'Especialistas / PT / AL', emoji: '🎨', color: '#7C3AED' },
      { id: 'direccion', name: 'Dirección y Personal', emoji: '⭐', color: '#B45309' }
    ]
  },
  colegio_completo: {
    label: 'Colegio Completo (Infantil a Bachillerato)',
    cycles: [
      { id: 'infantil', name: 'Infantil', emoji: '🧸', color: '#E11D48' },
      { id: 'primaria-1', name: '1.º y 2.º Primaria', emoji: '✏️', color: '#D97706' },
      { id: 'primaria-2', name: '3.º y 4.º Primaria', emoji: '📚', color: '#059669' },
      { id: 'primaria-3', name: '5.º y 6.º Primaria', emoji: '🚀', color: '#2563EB' },
      { id: 'eso', name: 'ESO', emoji: '🧪', color: '#7C3AED' },
      { id: 'bachillerato', name: 'Bachillerato', emoji: '🎓', color: '#0F766E' },
      { id: 'pas', name: 'Orientación y Administración', emoji: '⭐', color: '#B45309' }
    ]
  },
  instituto_fp: {
    label: 'Instituto / FP',
    cycles: [
      { id: 'eso-1', name: '1.º Ciclo ESO', emoji: '📘', color: '#2563EB' },
      { id: 'eso-2', name: '2.º Ciclo ESO', emoji: '🔬', color: '#7C3AED' },
      { id: 'bachillerato', name: 'Bachillerato', emoji: '🎓', color: '#059669' },
      { id: 'fp-basica', name: 'FP Básica / Grado Medio', emoji: '🛠️', color: '#D97706' },
      { id: 'fp-superior', name: 'FP Grado Superior', emoji: '💻', color: '#E11D48' },
      { id: 'directiva', name: 'Equipo Directivo y PAS', emoji: '⭐', color: '#B45309' }
    ]
  }
};

export const DEFAULT_MISSIONS = [
  {
    id: 'm1',
    title: 'Operación Timbre del Viernes',
    text: 'Poned todos cara de viernes a las 14:00 cuando suena el timbre y salís corriendo al coche.'
  },
  {
    id: 'm2',
    title: 'Brindis Improvisado',
    text: 'Brindad en la foto con lo primero que tengáis en la mesa (¡vale un tenedor, una servilleta o un trozo de pan!).'
  },
  {
    id: 'm3',
    title: 'Coro Oficial de Villancicos',
    text: 'Formación de coro navideño cantando "Pero mira cómo beben" a pleno pulmón y con mucha entrega.'
  },
  {
    id: 'm4',
    title: 'Misterio en la Fotocopiadora',
    text: 'Poned todos cara de drama total: "¿Quién se ha vuelto a dejar la fotocopiadora atascada antes de las 9?".'
  },
  {
    id: 'm5',
    title: 'Supervivientes del Trimestre',
    text: 'Abrazo grupal épico nivel: "Hemos sobrevivido a las evaluaciones, los boletines y el festival de Navidad".'
  },
  {
    id: 'm6',
    title: 'Portada de Revista Escolar',
    text: 'Posad como modelos de gala para la portada especial de la revista del cole, versión fiesta VIP.'
  },
  {
    id: 'm7',
    title: 'Silencio en la Fila',
    text: 'Todos haciendo el gesto mítico de "¡Chist! Que no nos oímos" como al subir del recreo.'
  },
  {
    id: 'm8',
    title: 'El/La del Café Eterno',
    text: 'Señalad todos con el dedo al compi del ciclo que nunca sobrevive a la mañana sin su café.'
  },
  {
    id: 'm9',
    title: 'El Reno Infiltrado',
    text: 'Foto de grupo súper seria y elegante... excepto UNA persona que tiene que poner cara de reno sorprendido.'
  },
  {
    id: 'm10',
    title: 'Claustro Dramático',
    text: 'Recread la cara oficial de "reunión de claustro un lunes por la tarde que se alarga veinte minutos más".'
  },
  {
    id: 'm11',
    title: '¡Mañana no se Madruga!',
    text: 'Todos con los brazos en alto celebrando que llegan las vacaciones y se apaga el despertador de las 7:00.'
  },
  {
    id: 'm12',
    title: 'Óscar al Mejor Ciclo',
    text: 'Encontrad algo rojo en la mesa y sostenedlo todos juntos como si fuera el Premio Óscar al Mejor Ciclo.'
  },
  {
    id: 'm13',
    title: 'Superhéroes del Recreo',
    text: 'Pose de superhéroes defendiendo el patio de balones perdidos y cordones desatados.'
  },
  {
    id: 'm14',
    title: 'Trenecito al Patio',
    text: 'Haceos la foto formando un trenecito navideño en fila india, ¡sin empujar y en orden!'
  },
  {
    id: 'm15',
    title: 'Sorpresa de Amigo Invisible',
    text: 'Todos poniendo cara de ilusión exagerada como si os hubieran regalado un viaje a Laponia.'
  },
  {
    id: 'm16',
    title: 'Estrellas del Belén',
    text: 'Elegid a una persona para que sea la Estrella de Belén en el centro y el resto hacedle reverencia.'
  }
];

export const DEFAULT_CONFIG = {
  schoolName: 'CEIP La Paz',
  eventTitle: 'Comida de Navidad 2026',
  welcomeSubtitle: 'Elige tu ciclo, cumple la misión secreta con tus compis y sube tu foto al Muro Navideño.',
  adminPin: '2026',
  cycles: SCHOOL_PRESETS.infantil_primaria.cycles,
  missions: DEFAULT_MISSIONS,
  supabaseUrl: 'https://lsetsiffofhyrtpokihw.supabase.co',
  supabaseKey: 'sb_publishable_jkbkNHr7u6toKh0nXqUvyg_bl227uZ3'
};

export const EMOJI_CHOICES = [
  '🧸', '✏️', '📚', '🚀', '🎨', '⭐', '🧪', '🎓', '🎵', '⚽',
  '🌍', '💻', '🛠️', '🎄', '🎅', '🦌', '⛄', '🎁', '🥂', '🔔'
];

export const COLOR_CHOICES = [
  '#E11D48', '#D97706', '#059669', '#2563EB',
  '#7C3AED', '#0F766E', '#B45309', '#DB2777'
];
