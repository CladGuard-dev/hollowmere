declare module 'virtual:wiki' {
  const articles: import('./wiki.js').Article[];
  export default articles;
}
