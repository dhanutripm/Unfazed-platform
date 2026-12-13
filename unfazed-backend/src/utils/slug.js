export const makeSlug = (value='therapist') => value.toLowerCase().trim()
 .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,45) || 'therapist';
