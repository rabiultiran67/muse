// Regenerates the placeholder product pictures: node make-images.js
const fs=require('fs');
const S={tee:'M140 110L200 90q50 35 100 0l60 20 60 80-55 40-25-30v220H160V200l-25 30-55-40z',
shirt:'M150 105L215 85l35 30 35-30 65 20 55 190-45 12-35-110v225H175V197l-35 110-45-12z',
dress:'M190 80h25q35 35 70 0h25l-10 110 80 250H120l80-250z',
jeans:'M175 80h150l25 370h-70l-30-260-30 260h-70z',
hoodie:'M185 120q5-70 65-70t65 70l50 20 45 190-45 12-30-105v193H165V237l-30 105-45-12 45-190z',
jacket:'M160 100l55-20 35 130 35-130 55 20 55 220-45 10-30-120v215H180V210l-30 120-45-10z',
skirt:'M190 130h120l75 270q-135 45-270 0z'};
const P=[['tee','#d9482b'],['tee','#1f3a93'],['shirt','#4f7d6b'],['shirt','#7aa6d9'],['dress','#b0306a'],['dress','#e0a100'],['jeans','#35507a'],['hoodie','#5b5f66'],['jacket','#6b4a2f'],['skirt','#2d6a4f'],['tee','#f08a24'],['hoodie','#7b4fa3']];
P.forEach(([s,c],i)=>fs.writeFileSync(`${__dirname}/public/img/p${i+1}.svg`,`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><rect width="500" height="500" fill="#e9ecf1"/><path d="${S[s]}" fill="${c}" stroke="#14213d" stroke-width="4" stroke-linejoin="round"/></svg>`));
