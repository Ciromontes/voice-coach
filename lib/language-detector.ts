/**
 * Detecta si el texto está principalmente en inglés o español.
 * Método simple basado en palabras comunes (suficiente para este caso).
 */
export function detectLanguage(text: string): 'en' | 'es' {
  // Palabras comunes en español
  const spanishWords = /\b(el|la|los|las|de|del|que|es|en|y|a|un|una|por|con|para|como|pero|hola|bien|muy|todo|hacer|estar|tener|ser|soy|eres|está|bueno|buena|gracias|por favor|cómo|qué|dónde|cuándo)\b/gi;

  // Palabras comunes en inglés
  const englishWords = /\b(the|is|are|you|your|to|of|and|a|in|it|for|on|with|as|at|be|this|have|from|or|one|had|but|what|all|were|we|when|there|can|an|will|my|would|who|how|where|why)\b/gi;

  const spanishMatches = (text.match(spanishWords) || []).length;
  const englishMatches = (text.match(englishWords) || []).length;

  console.log('[language-detector]', {
    text: text.substring(0, 50),
    spanish: spanishMatches,
    english: englishMatches,
    detected: spanishMatches > englishMatches ? 'es' : 'en',
  });

  return spanishMatches > englishMatches ? 'es' : 'en';
}

/**
 * Convierte código de idioma corto a formato BCP-47 para NVIDIA TTS
 */
export function toBCP47(lang: 'en' | 'es'): 'en-US' | 'es-US' {
  return lang === 'es' ? 'es-US' : 'en-US';
}
