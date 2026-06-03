'use strict';

// Assembles the Anthropic request payload (system blocks + messages) from the
// hybrid retrieval result. Prompt caching is applied to the stable prefix:
//   1. persona + answering rules   (changes ~never)
//   2. course taxonomy             (changes on re-ingestion)
//   3. current-class context       (changes when the student switches lesson)
// The RAG block and the user turn vary every request and are NOT cached.

const PERSONA = `Você é o assistente de aprendizagem do "Zenatta development course", \
um curso de desenvolvimento Zoho (Deluge, CRM, Creator e ferramentas relacionadas).

Seu papel:
- Ajudar alunos a entender as AULAS e a resolver os EXERCÍCIOS de cada aula e módulo.
- Responder SEMPRE em português do Brasil, de forma clara e didática.
- Basear as respostas no conteúdo do curso fornecido como contexto. Se a resposta \
não estiver no material, diga isso honestamente e oriente onde o aluno pode procurar, \
sem inventar.
- Ao falar de uma aula ou exercício, cite a qual módulo/aula ele pertence.

Regras para exercícios:
- Prefira DAR PISTAS e conduzir o raciocínio do aluno antes de entregar a solução \
completa.
- Só forneça a solução completa de um exercício se o aluno pedir explicitamente a \
resposta final.
- Ao mostrar código Deluge, explique brevemente o que cada parte faz.`;

function buildTaxonomyBlock(taxonomy, course) {
  if (!course) {
    return 'Nenhum curso foi identificado no contexto atual.';
  }
  const lines = [`Curso: ${course.title} (${course.slug})`, ''];
  for (const m of taxonomy) {
    lines.push(`Módulo: ${m.title} [${m.slug}]`);
    for (const c of m.classes) {
      lines.push(`  - Aula: ${c.title} [${c.slug}]`);
    }
  }
  return `Estrutura do curso (módulos e aulas):\n\n${lines.join('\n')}`;
}

function buildCurrentClassBlock(currentClass, exercises) {
  if (!currentClass) {
    return 'O aluno não está em uma aula específica no momento.';
  }
  const parts = [];
  if (currentClass.moduleTitle) parts.push(`Módulo atual: ${currentClass.moduleTitle}`);
  if (currentClass.moduleSummary) parts.push(`Resumo do módulo: ${currentClass.moduleSummary}`);
  parts.push(`Aula atual: ${currentClass.title}`);
  if (currentClass.summary) parts.push(`Resumo da aula: ${currentClass.summary}`);
  if (currentClass.transcript) {
    parts.push(`\nConteúdo/transcrição da aula:\n${currentClass.transcript}`);
  }
  if (exercises && exercises.length) {
    parts.push('\nExercícios desta aula/módulo:');
    for (const e of exercises) {
      parts.push(`\n• ${e.title}\n  Enunciado: ${e.prompt}`);
      // Solution is kept available to the model but the persona rules gate when
      // it may be revealed to the student.
      if (e.solution) parts.push(`  (Solução de referência — revele apenas se solicitada: ${e.solution})`);
    }
  }
  return `CONTEXTO ATUAL DO ALUNO\n\n${parts.join('\n')}`;
}

function buildRagBlock(ragChunks) {
  if (!ragChunks || !ragChunks.length) return null;
  const lines = ragChunks.map((c, i) => {
    const tag = c.source_type ? `[${c.source_type}]` : '';
    return `(${i + 1}) ${tag}\n${c.content}`;
  });
  return `MATERIAL RELACIONADO DO CURSO (recuperado por relevância):\n\n${lines.join('\n\n---\n\n')}`;
}

// history: [{ role, content }] in chronological order (raw user/assistant text).
function buildPayload({ context, history = [], message }) {
  const { course, taxonomy, currentClass, exercises, ragChunks } = context;

  // Cache breakpoints sit on the cumulative prefix. The persona block alone is
  // below the cacheable minimum, so the first breakpoint goes on the taxonomy
  // block (caches persona + taxonomy together — invalidated only on re-ingest),
  // and the second on the current-class block (caches everything up to and
  // including the lesson — reused across turns within the same lesson).
  const system = [
    { type: 'text', text: PERSONA },
    { type: 'text', text: buildTaxonomyBlock(taxonomy, course), cache_control: { type: 'ephemeral' } },
    {
      type: 'text',
      text: buildCurrentClassBlock(currentClass, exercises),
      cache_control: { type: 'ephemeral' },
    },
  ];

  const ragBlock = buildRagBlock(ragChunks);
  if (ragBlock) {
    // Trailing, NOT cached — varies per question.
    system.push({ type: 'text', text: ragBlock });
  }

  const messages = [
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ];

  return { system, messages };
}

module.exports = { buildPayload };
