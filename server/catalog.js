import { jacketModels } from '../shared/jacket-models.js';

export const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
export const cuts = ['Biker', 'Bomber', 'Racer'];

const inventory = {
  'the-monarch': {
    price: 48900,
    details: 'Smooth black leather, asymmetric metal zipper, zip cuffs, belted hem and satin lining.',
    stock: { XS: 3, S: 6, M: 8, L: 8, XL: 5, XXL: 2 },
  },
  'the-heritage': {
    price: 45900,
    details: 'Smooth tobacco leather, straight metal zipper, ribbed cuffs and hem, two welt pockets and satin lining.',
    stock: { XS: 2, S: 5, M: 8, L: 8, XL: 5, XXL: 3 },
  },
  'the-apex': {
    price: 47900,
    details: 'Graphite leather, snap stand collar, straight metal zipper, two zip pockets and satin lining.',
    stock: { XS: 2, S: 6, M: 7, L: 7, XL: 4, XXL: 2 },
  },
};

export const catalog = jacketModels.map((model, position) => ({
  ...model,
  ...inventory[model.slug],
  active: true,
  position,
}));
