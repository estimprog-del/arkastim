export type LegalKind = 'privacy' | 'cookies' | 'legal';

export const LEGAL_TITLES: Record<LegalKind, string> = {
  privacy: 'Política de Privacidad',
  cookies: 'Política de Cookies',
  legal: 'Aviso Legal y Contacto',
};

export const CONTACT_EMAIL = 'estimprog@gmail.com';
export const DEVELOPER_SITE = 'https://estimprog-del.github.io/arkastim/';
export const REPOSITORY_URL = 'https://github.com/estimprog-del/arkastim';
export const LAST_UPDATED = 'Diciembre de 2026';

const CONTACT_LINK = `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>`;

export function legalContent(kind: LegalKind): string {
  switch (kind) {
    case 'privacy':
      return `
        <p class="legal-date">Última actualización: ${LAST_UPDATED}</p>
        <h3>1. Responsable</h3>
        <p>ARKASTIM es un juego web gratuito desarrollado por <strong>estimprog</strong>. Para cualquier consulta sobre privacidad puedes escribir a ${CONTACT_LINK}. Sitio del desarrollador: <a href="${DEVELOPER_SITE}" target="_blank" rel="noopener noreferrer">${DEVELOPER_SITE}</a>.</p>

        <h3>2. Qué datos se tratan</h3>
        <p>El juego no tiene cuentas, formularios, compras ni recopila datos personales directamente. En tu propio dispositivo se guarda:</p>
        <ul>
          <li><strong>Almacenamiento local (localStorage):</strong> récord, niveles desbloqueados, mejores puntuaciones, último nivel jugado, preferencia de sonido, tu decisión sobre cookies y una copia del número de visitas mostrado.</li>
          <li><strong>Almacenamiento de sesión (sessionStorage):</strong> una marca para que el contador de visitas no se incremente más de una vez por sesión.</li>
        </ul>
        <p>Estos datos permanecen en tu navegador y no se envían a ningún servidor. Puedes borrarlos desde la configuración de tu navegador.</p>

        <h3>3. Publicidad (Google AdSense)</h3>
        <p>Si aceptas las cookies publicitarias, se carga Google AdSense. Google y sus socios pueden usar cookies, identificadores del dispositivo o tecnologías similares para mostrar anuncios, medir su rendimiento y limitar la frecuencia. Esto puede implicar el tratamiento de identificadores en línea y datos técnicos como la dirección IP por parte de <strong>Google LLC</strong>, que puede tratar datos fuera del Espacio Económico Europeo con las garantías que Google documenta.</p>
        <p>Si rechazas las cookies publicitarias, el script de AdSense <strong>no se carga</strong> y no se muestran anuncios personalizados. Puedes consultar la política de Google en <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">policies.google.com/privacy</a> y gestionar la personalización en <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</p>

        <h3>4. Contador anónimo de visitas</h3>
        <p>La pantalla de inicio puede mostrar un contador agregado de visitas usando el servicio gratuito <a href="https://abacus.jasoncameron.dev" target="_blank" rel="noopener noreferrer">Abacus</a>. No se envía tu nombre, correo ni ningún identificador propio: sólo se solicita el total acumulado del contador de ARKASTIM. El proveedor puede ver la dirección IP de la petición, como en cualquier acceso a Internet, para poder responderla. Si el servicio falla, está bloqueado o no hay red, el contador se oculta y el juego sigue funcionando con normalidad.</p>

        <h3>5. Finalidades y bases legales</h3>
        <ul>
          <li><strong>Funcionamiento del juego y guardado local:</strong> necesidad técnica del servicio que solicitas.</li>
          <li><strong>Publicidad y medición:</strong> tu consentimiento (art. 6.1.a RGPD), que puedes retirar en cualquier momento desde «Preferencias de cookies».</li>
          <li><strong>Contador agregado de visitas:</strong> consentimiento para la carga del contador y el interés legítimo en conocer el uso agregado del juego.</li>
        </ul>

        <h3>6. Conservación</h3>
        <p>Los datos guardados en tu navegador se conservan hasta que los borres o límites el almacenamiento. La decisión sobre cookies se conserva hasta que la cambies. Los datos publicitarios se conservan según las políticas de Google. El contador no guarda información personal asociada a ti en este sitio.</p>

        <h3>7. Tus derechos</h3>
        <p>Puedes solicitar acceso, rectificación, supresión, limitación, oposición o portabilidad, y retirar tu consentimiento, escribiendo a ${CONTACT_LINK}. También puedes reclamar ante la autoridad de protección de datos competente de tu país. Para gestionar las cookies de este sitio usa el enlace «Preferencias de cookies» del pie de página.</p>

        <h3>8. Menores</h3>
        <p>ARKASTIM es un juego apto para todo público, pero no está dirigido a menores de 14 años ni recopila conscientemente datos personales de menores. Si un tutor considera que un menor nos ha enviado datos, puede escribirnos para eliminarlos.</p>

        <h3>9. Cambios</h3>
        <p>Esta política puede actualizarse si cambian el juego o los servicios utilizados. La versión vigente estará siempre disponible desde el pie de página.</p>
      `;

    case 'cookies':
      return `
        <p class="legal-date">Última actualización: ${LAST_UPDATED}</p>
        <p>Una cookie es un pequeño archivo que un sitio guarda en tu navegador. ARKASTIM también usa almacenamiento local y de sesión, que funcionan de forma parecida pero no se envían automáticamente en cada petición.</p>

        <h3>1. Tecnologías necesarias (siempre activas)</h3>
        <p>Son imprescindibles para recordar tu progreso, tus récords, el sonido silenciado y tu elección de cookies. Se guardan únicamente en tu dispositivo mediante las claves <code>arkastim.*</code> de localStorage y sessionStorage. No se usan para rastrearte.</p>

        <h3>2. Tecnologías publicitarias (opcionales)</h3>
        <p>Sólo se cargan si pulsas «Aceptar» o activas la publicidad en «Configurar». Google AdSense puede instalar cookies propias o de terceros (por ejemplo, identificadores publicitarios) para servir anuncios, limitar la frecuencia y medir impresiones. El tratamiento lo realiza Google como tercero; puedes consultar su política en <a href="https://policies.google.com/technologies/cookies" target="_blank" rel="noopener noreferrer">policies.google.com/technologies/cookies</a>.</p>
        <p>Si eliges «Rechazar», el script de AdSense no se inyecta y no se crean estas cookies desde ARKASTIM. Los anuncios no son necesarios para jugar.</p>

        <h3>3. Contador de visitas</h3>
        <p>No usa cookies. Una marca en sessionStorage evita incrementar el contador más de una vez por sesión. La consulta al servicio externo Abacus sólo devuelve el total agregado.</p>

        <h3>4. Cómo cambiar tu elección</h3>
        <ul>
          <li>Usa «Preferencias de cookies» en el pie de página para aceptar, rechazar o configurar.</li>
          <li>Puedes borrar cookies y almacenamiento desde la configuración de tu navegador.</li>
          <li>Puedes desactivar la personalización de anuncios en <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</li>
        </ul>
        <p>Ten en cuenta que rechazar las cookies publicitarias no elimina las cookies que Google hubiera instalado en otras webs.</p>
      `;

    case 'legal':
      return `
        <p class="legal-date">Última actualización: ${LAST_UPDATED}</p>
        <h3>1. Titular</h3>
        <p>ARKASTIM es un proyecto de entretenimiento desarrollado por <strong>estimprog</strong>. Contacto: ${CONTACT_LINK}. Sitio del desarrollador: <a href="${DEVELOPER_SITE}" target="_blank" rel="noopener noreferrer">${DEVELOPER_SITE}</a>. Repositorio: <a href="${REPOSITORY_URL}" target="_blank" rel="noopener noreferrer">${REPOSITORY_URL}</a>.</p>

        <h3>2. Objeto</h3>
        <p>Este sitio ofrece un juego arcade de rompe-ladrillos gratuito, sin registro ni descarga obligatoria, junto con información sobre el proyecto y sus políticas legales. El acceso implica aceptar este aviso en lo que resulte aplicable.</p>

        <h3>3. Propiedad intelectual</h3>
        <p>El nombre ARKASTIM, el logotipo, los gráficos generados y el código son obra de su desarrollador. No se permite su reproducción, distribución ni modificación con fines comerciales sin autorización expresa. Los fondos y efectos son generados proceduralmente por el propio juego.</p>

        <h3>4. Uso permitido</h3>
        <p>Puedes usar el juego para fines personales y lúdicos. No está permitido intentar interrumpir el servicio, realizar ataques, extraer datos de forma automatizada abusiva ni usar el sitio para fines ilícitos.</p>

        <h3>5. Publicidad</h3>
        <p>El sitio puede mostrar anuncios de Google AdSense sólo con tu consentimiento. Los anuncios están identificados como tales. ARKASTIM no controla los productos o servicios anunciados por terceros y no asume responsabilidad por ellos.</p>

        <h3>6. Responsabilidad</h3>
        <p>El juego se ofrece «tal cual», sin garantía de disponibilidad ininterrumpida ni de ausencia de errores. La navegación por sitios externos enlazados es responsabilidad de quien los visita. Nada de este aviso limita derechos que la ley de consumo reconozca de forma imperativa.</p>

        <h3>7. Enlaces externos</h3>
        <p>Este sitio enlaza a servicios de terceros (Google, Abacus, GitHub). No somos responsables de sus contenidos ni de sus políticas.</p>

        <h3>8. Contacto y consultas</h3>
        <p>Para consultas, sugerencias o problemas técnicos: ${CONTACT_LINK}.</p>

        <h3>9. Legislación aplicable</h3>
        <p>Este aviso se interpreta conforme a la normativa aplicable en materia de protección de datos, consumo y servicios de la sociedad de la información. Cualquier controversia se someterá a los tribunales que correspondan según la ley.</p>
      `;
  }
}
