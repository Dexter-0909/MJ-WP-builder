/** Bounded class-name resolution over native PHP tokens, never customer code execution. */
export function unresolvedWordPressClasses(tokens) {
  const sections = [];
  let section = {namespace: '', tokens: [], depth: 0};
  let depth = 0;
  sections.push(section);
  for (let i = 0; i < tokens.length; i++) {
    const [kind, text] = tokens[i];
    if (kind === 'T_NAMESPACE') {
      let name = '';
      while (++i < tokens.length && ![';', '{'].includes(tokens[i][1])) name += tokens[i][1];
      const bracketed = tokens[i]?.[1] === '{';
      if (bracketed) depth++;
      section = {namespace: name, tokens: [], depth, bracketed};
      sections.push(section);
      continue;
    }
    if (text === '}' && section.bracketed && depth === section.depth) {
      depth--;
      section = {namespace: '', tokens: [], depth};
      sections.push(section);
      continue;
    }
    section.tokens.push({kind, text, depth});
    if (text === '{') depth++;
    if (text === '}') depth--;
  }
  const declarations = new Map();
  for (const current of sections) {
    const names = declarations.get(current.namespace.toLowerCase()) ?? new Set();
    current.tokens.forEach((token, i) => {
      if (['T_CLASS', 'T_INTERFACE', 'T_TRAIT', 'T_ENUM'].includes(token.kind) && current.tokens[i + 1]?.kind === 'T_STRING') {
        names.add(current.tokens[i + 1].text.toLowerCase());
      }
    });
    declarations.set(current.namespace.toLowerCase(), names);
  }
  const findings = [];
  for (const current of sections.filter(item => item.namespace)) {
    const imports = new Set();
    for (let i = 0; i < current.tokens.length; i++) {
      const token = current.tokens[i];
      if (token.kind !== 'T_USE' || token.depth !== current.depth || current.tokens[i + 1]?.text === '(') continue;
      const parts = [];
      while (++i < current.tokens.length && current.tokens[i].text !== ';') parts.push(current.tokens[i]);
      // Function/constant imports never import classes. Mixed grouped uses carry
      // that marker on the individual item, so evaluate each group member below.
      if (['T_FUNCTION', 'T_CONST'].includes(parts[0]?.kind)) continue;
      const brace = parts.findIndex(part => part.text === '{');
      const members = brace < 0 ? parts : parts.slice(brace + 1, -1);
      let item = [];
      const add = () => {
        if (!item.length || ['T_FUNCTION', 'T_CONST'].includes(item[0].kind)) return;
        const alias = item.findIndex(part => part.kind === 'T_AS');
        const name = alias >= 0 ? item[alias + 1]?.text : item.map(part => part.text).join('').split('\\').at(-1);
        if (name) imports.add(name.toLowerCase());
      };
      for (const member of members) {
        if (member.text === ',') {add(); item = [];}
        else item.push(member);
      }
      add();
    }
    current.tokens.forEach((token, i) => {
      if (!['T_NEW', 'T_INSTANCEOF'].includes(token.kind)) return;
      const name = current.tokens[i + 1];
      if (name?.kind !== 'T_STRING' || !/^WP_/i.test(name.text)) return;
      if (imports.has(name.text.toLowerCase()) || declarations.get(current.namespace.toLowerCase()).has(name.text.toLowerCase())) return;
      findings.push({namespace: current.namespace, class: name.text, issue: 'Unqualified WordPress class has no class import or declaration in this namespace; use a global \\ reference or an explicit import'});
    });
  }
  return findings;
}
