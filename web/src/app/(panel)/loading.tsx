/** Enquanto a página busca os dados: título e blocos no lugar, para o clique responder na hora. */
export default function Loading() {
  return (
    <div className="page-loading" role="status" aria-label="Carregando">
      <div className="skeleton page-loading-title" />
      <div className="skeleton page-loading-sub" />
      <div className="page-loading-cards">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </div>
      <div className="skeleton page-loading-body" />
    </div>
  );
}
