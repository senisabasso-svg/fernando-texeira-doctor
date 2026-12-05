/** Seed inicial de fichas (solo se crea si el slug no existe; no pisa ediciones del personal). */
export const DEFAULT_KNOWLEDGE = [
  {
    slug: 'horarios',
    topic: 'Horarios y disponibilidad',
    keywords: [
      'horario',
      'horarios',
      'atienden',
      'abierto',
      'sabado',
      'domingo',
      'urgencia',
      'guardia',
    ],
    context: `Horarios confirmados: lunes y viernes 10–16 hs; martes a jueves 14–19 hs.
Atención de lunes a viernes (no hay agenda de sábado/domingo).
Fuera de ese horario no hay guardia; dentro del horario sí pueden existir turnos de urgencia en el día.
Dirección: Uruguay 1580, Barrio Centro, Salto. Tel. 4733 4971.
Comunicar horarios con tono profesional, sin sonar a rechazo.`,
    channel: 'ambos',
    sortOrder: 10,
  },
  {
    slug: 'turnos',
    topic: 'Turnos y Consultas',
    keywords: [
      'turno',
      'turnos',
      'cita',
      'agendar',
      'agenda',
      'reservar',
      'sacar turno',
      'urgencia',
      'duracion',
      'cuanto dura',
    ],
    context: `En la web los turnos se piden por la pestaña Consultas (el chat) o al Tel. 4733 4971. La pestaña Agenda solo muestra horarios; no reserva. Por WhatsApp se pueden coordinar en el mismo chat.
Datos útiles: nombre, teléfono y motivo.
Ideal: sacar turno con ~1 semana de anticipación para coincidir con el horario deseado.
Si el paciente es flexible con el horario, puede pedir en cualquier momento.
Hay turnos de urgencia en el día (dentro del horario de atención).
Duraciones aproximadas: evaluación ~15 min; ortodoncia 15–30 min según el trabajo; limpieza de sarro ~15 min; resinas mínimo 30 min (depende de cuántas); extracción ~30 min.
La evaluación no tiene costo.`,
    channel: 'ambos',
    sortOrder: 20,
  },
  {
    slug: 'precios-evaluacion',
    topic: 'Precios, evaluación y pagos',
    keywords: [
      'precio',
      'precios',
      'cuanto sale',
      'cuánto sale',
      'costo',
      'vale',
      'evaluacion',
      'evaluación',
      'gratis',
      'pago',
      'pagos',
      'cuotas',
      'cosalco',
      'mercado pago',
      'compra agil',
      'compra ágil',
      'tarjeta',
      'extraccion',
      'ortodoncia',
    ],
    context: `Consultas frecuentes: si colocan ortodoncia y cuánto vale; precio de extracción; si la evaluación tiene costo.
Hechos: sí colocan ortodoncia; la evaluación NO tiene costo; los precios de tratamientos no se dan por chat — se definen en el consultorio y la persona debe venir.
Medios de pago: efectivo, transferencia, débito, Cosalco hasta 12 pagos sin recargo, Mercado Pago, Compra ágil, tarjetas hasta 12 pagos.
No inventar montos.`,
    channel: 'ambos',
    sortOrder: 30,
  },
  {
    slug: 'servicios',
    topic: 'Servicios',
    keywords: [
      'servicio',
      'servicios',
      'implante',
      'implantes',
      'endodoncia',
      'ninos',
      'niños',
      'blanqueamiento',
      'resina',
      'sarro',
      'limpieza',
      'cirugia',
      'protesis',
    ],
    context: `Servicios confirmados: ortodoncia, implantes, prótesis, cirugías/extracciones, limpieza de sarro, resinas/caries, blanqueamiento, endodoncia.
El consultorio atiende también a niños.
Dr. Fernando Texeira Núñez: odontólogo, ortodoncista, implantólogo y cirujano.
Nunca digas que no atienden a algún paciente; orientá con profesionalismo a evaluación / pedir turno en Consultas si hace falta.`,
    channel: 'ambos',
    sortOrder: 40,
  },
  {
    slug: 'ortodoncia',
    topic: 'Ortodoncia',
    keywords: [
      'ortodoncia',
      'bracket',
      'brackets',
      'alambre',
      'aparato',
      'cera',
      'control',
      'mate',
      'pegajoso',
      'chicle',
      'palomitas',
      'pochoclo',
      'molesta',
      'duele',
    ],
    context: `Notas del consultorio sobre ortodoncia:
- Tras colocar/ajustar: no necesariamente “duele”; puede molestar. Si molesta mucho, consultá en el consultorio antes de automedicarte; no indiques dosis por este canal.
- Alambre suelto o que pincha: cubrir con cera de ortodoncia si tienen y venir al consultorio. No manipular el alambre con herramientas en casa.
- Bracket despegado: pedir turno y venir a recementar, sobre todo si el próximo control está lejos.
- Mate: sí se puede. Evitar dulces pegajosos, chicles, palomitas, nueces, hielo, alimentos duros y bebidas azucaradas.
- Faltar a un control atrasa el tratamiento.
- Higiene: cepillado frecuente alrededor de brackets; usá cepillo interproximal; también ayudan interdental / hilo con enhebrador.
Usá estas notas como base y redactá una respuesta clara y empática; no copies el listado tal cual.`,
    channel: 'ambos',
    sortOrder: 50,
  },
  {
    slug: 'protesis',
    topic: 'Prótesis',
    keywords: [
      'protesis',
      'prótesis',
      'dentadura',
      'adhesivo',
      'floja',
      'lastima',
      'rompio',
      'rompió',
    ],
    context: `Notas del consultorio sobre prótesis:
- Lavar con jabón neutro y cepillo dental.
- Sacarla para dormir.
- Si lastima: consultar.
- Si queda un poco floja: pueden usar adhesivo para prótesis.
- Si se rompe: sacar turno; se evalúa reparación o prótesis nueva; ambas opciones tienen costo.
Redactá en tono natural; no enumeres como protocolo rígido salvo que el paciente pida el paso a paso.`,
    channel: 'ambos',
    sortOrder: 60,
  },
  {
    slug: 'postextraccion',
    topic: 'Post extracción',
    keywords: [
      'extraccion',
      'extracción',
      'saque',
      'sacar muela',
      'gasa',
      'post',
      'operacion',
      'operación',
      'fumar',
      'buche',
      'succion',
    ],
    context: `Indicaciones del consultorio post extracción (para que armes una respuesta completa y clara):
- Morder la gasa 2 horas.
- Primera noche: cabeza alta, dos almohadas.
- 48 hs NO: mate, succionar, fumar, buches, ejercicio ni esfuerzo físico.
- Alimentación blanda/líquida, preferentemente fría; masticar del lado contrario mínimo 48 hs.
- Higiene normal sin pasar el cepillo por el lado intervenido.
- Dolor: tomar lo recetado en el momento (no inventar otras medicaciones).
Podés organizar la respuesta de forma amigable (primeras horas / 48 hs / alimentación), sin sonar a lista robótica.`,
    channel: 'ambos',
    sortOrder: 70,
  },
  {
    slug: 'dolor-urgencia',
    topic: 'Dolor y urgencias',
    keywords: [
      'dolor',
      'hinchazon',
      'hinchazón',
      'fiebre',
      'urgencia',
      'emergencia',
      'trismo',
      'tragar',
      'antibiotico',
      'antibiótico',
      'absceso',
    ],
    context: `Protocolo del consultorio ante dolor/urgencia:
- No diagnosticar ni indicar antibióticos ni dosis por chat.
- Señales de alarma (hinchazón facial creciente, fiebre alta, dificultad para tragar o abrir la boca, malestar general): derivar a emergencia médica/hospitalaria de inmediato; no hay guardia odontológica nocturna.
- Fuera de horario: Tel. 4733 4971 para orientación al día siguiente; priorizar turno de urgencia en el primer horario hábil.
- Dentro de horario: ofrecer turno de urgencia del día vía este chat.
- Automedicación / autoextracción: desaconsejar con firmeza.`,
    channel: 'ambos',
    sortOrder: 15,
  },
] as const
