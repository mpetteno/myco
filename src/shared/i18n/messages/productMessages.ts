/* Messages of the products of the catalogue and their rates. */

export const productMessages = {
  'product.categoryRate': 'Default category rate per square metre',
  'product.addProduct': 'Add product',
  'product.addCategory': 'Add product category',
  'product.searchProducts': 'Search products',
  'product.searchCategories': 'Search product categories',
  'product.products': 'Products',
  'product.categories': 'Product categories',
  'product.invalid': 'Check the products, application amounts and preparation details.',
  'product.unavailable': 'Product catalogue data could not be loaded.',
  'product.category': 'Category',
  'product.rate': 'Label rate per square metre',
  'product.unit': 'Unit',
  'product.archive': 'Archive',
  'product.restore': 'Restore',
  'product.archived': 'Archived',
  'product.none': 'None',
} as const;

export const italianProductMessages: Record<keyof typeof productMessages, string> = {
  'product.categoryRate': 'Dose predefinita della categoria al metro quadrato',
  'product.addProduct': 'Aggiungi prodotto',
  'product.addCategory': 'Aggiungi categoria di prodotto',
  'product.searchProducts': 'Cerca prodotti',
  'product.searchCategories': 'Cerca categorie di prodotto',
  'product.products': 'Prodotti',
  'product.categories': 'Categorie di prodotto',
  'product.invalid': 'Controlla i prodotti, le quantità e i dettagli della preparazione.',
  'product.unavailable': 'Impossibile caricare i dati del catalogo prodotti.',
  'product.category': 'Categoria',
  'product.rate': 'Dose da etichetta per metro quadrato',
  'product.unit': 'Unità',
  'product.archive': 'Archivia',
  'product.restore': 'Riattiva',
  'product.archived': 'Archiviato',
  'product.none': 'Nessuno',
};
