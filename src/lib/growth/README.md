# Referencias OMS de crecimiento

Cacotas incorpora las tablas LMS de la OMS para peso para la edad y longitud/altura para la edad (0–5 años), para ambos sexos.

- Los datos de referencia proceden de WHO Child Growth Standards y se distribuyen en las tablas generadas del proyecto `who-growth-standards`.
- El cálculo LMS y la conversión de puntuación Z a percentil se ejecutan localmente en el dispositivo.
- Se conserva el aviso de licencia del código de origen en `LICENSE-who-growth-standards`; las tablas subyacentes son datos publicados por la OMS y no están cubiertas por esa licencia.
- Proyecto de origen: https://github.com/SunnySeedApp/who-growth-standards
- Fuente primaria: https://www.who.int/tools/child-growth-standards

Cacotas solo muestra los percentiles si hay sexo y fecha de nacimiento. En prematuros aplica la edad corregida hasta los dos años, cuando se conocen las semanas de gestación. No se extrapolan valores fuera del rango publicado y se ocultan mediciones con puntuaciones Z extremas (|Z| > 5), que la OMS considera biológicamente implausibles. Los percentiles describen la posición respecto a una población de referencia y no son un diagnóstico.
