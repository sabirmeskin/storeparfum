-- Idempotent Seed Data for Maison Atlas (FR / AR Perfume Store)

DO $$
DECLARE
  v_count INTEGER;
  p1_id INTEGER;
  p2_id INTEGER;
  p3_id INTEGER;
  p4_id INTEGER;
  p5_id INTEGER;
  p6_id INTEGER;
BEGIN
  -- 1. Settings (single-row configuration)
  SELECT COUNT(*) INTO v_count FROM settings;
  IF v_count = 0 THEN
    INSERT INTO settings (
      store_name_fr,
      store_name_ar,
      logo_url,
      whatsapp_number,
      currency,
      hero_title_fr,
      hero_title_ar,
      hero_subtitle_fr,
      hero_subtitle_ar,
      footer_text_fr,
      footer_text_ar
    ) VALUES (
      'Maison Atlas',
      'دار أطلس للعطور',
      '',
      '212600000000',
      'MAD',
      'L''Art de la Haute Parfumerie Orientale & Contemporaine',
      'فن العطور الفاخرة بين الأصالة الشرقية والأناقة المعاصرة',
      'Des extraits rares façonnés avec des essences nobles d''oud, de rose de Damas, d''ambre gris et de cèdre de l''Atlas. Livraison partout au Maroc.',
      'خلاصات عطرية نادرة من دهن العود، ورد دمشق، العنبر وأرز الأطلس. توصيل سريع إلى جميع مدن المغرب.',
      'Maison Atlas — Haute Parfumerie au Maroc. Paiement à la livraison ou commande directe sur WhatsApp.',
      'دار أطلس — عطور فاخرة في المغرب. الدفع عند الاستلام أو الطلب المباشر عبر واتساب.'
    );
  END IF;

  -- 2. Moroccan Cities
  SELECT COUNT(*) INTO v_count FROM cities;
  IF v_count = 0 THEN
    INSERT INTO cities (name_fr, name_ar, delivery_fee, active) VALUES
      ('Rabat', 'الرباط', 25.00, TRUE),
      ('Casablanca', 'الدار البيضاء', 25.00, TRUE),
      ('Marrakech', 'مراكش', 35.00, TRUE),
      ('Tanger', 'طنجة', 35.00, TRUE),
      ('Agadir', 'أكادير', 40.00, TRUE);
  END IF;

  -- 3. Luxury Bilingual Perfumes & Bottle Variants
  SELECT COUNT(*) INTO v_count FROM products;
  IF v_count = 0 THEN
    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Oud Impérial de Marrakech',
      'عود مراكش الملكي',
      'Un sillage profond et majestueux où le bois d''oud fumé rencontre le safran doré et la résine d''encens.',
      'عطر شرقي عميق ومهيب يمتزج فيه دخان العود الفاخر مع خيوط الزعفران الذهبي وراتنج اللبان.',
      'Safran, Oud du Cambodge, Cuir, Encens',
      'زعفران، عود كمبودي، جلد، بخور',
      'oriental',
      '/images/perfume-oud.svg',
      TRUE,
      TRUE
    ) RETURNING id INTO p1_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p1_id, '30ml', 390.00, TRUE),
      (p1_id, '50ml', 590.00, TRUE),
      (p1_id, '100ml', 890.00, TRUE);

    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Rose de Dadès',
      'وردة دادس المخملية',
      'Une ode lumineuse à la rose marocaine récoltée à l''aube, adoucie par la pivoine fraîche et la vanille bourbon.',
      'تحية مشرقة لوردة قلعة مكونة المقطوفة عند الفجر، مع لمسة ناعمة من الفاوانيا والفانيليا الدافئة.',
      'Bergamote, Rose de Damas, Pivoine, Musc Blanc',
      'برغموت، ورد دمشقي، فاوانيا، مسك أبيض',
      'femme',
      '/images/perfume-rose.svg',
      TRUE,
      TRUE
    ) RETURNING id INTO p2_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p2_id, '30ml', 320.00, TRUE),
      (p2_id, '50ml', 480.00, TRUE),
      (p2_id, '100ml', 740.00, FALSE);

    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Ambre Saharien',
      'عنبر الصحراء الذهبي',
      'Chaleur enveloppante des dunes au crépuscule, mêlant ambre gris, fève tonka et bois de santal crémeux.',
      'دفء الكثبان الرملية عند الغروب في توليفة ساحرة من العنبر، حبوب التونكا وخشب الصندل.',
      'Cardamome, Ambre Gris, Fève Tonka, Santal',
      'هيل، عنبر، حبوب التونكا، خشب الصندل',
      'unisexe',
      '/images/perfume-ambre.svg',
      TRUE,
      TRUE
    ) RETURNING id INTO p3_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p3_id, '30ml', 340.00, TRUE),
      (p3_id, '50ml', 510.00, TRUE),
      (p3_id, '100ml', 790.00, TRUE);

    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Cèdre de l''Atlas Noir',
      'أرز الأطلس الأسود',
      'Boisé aromatique racé pour homme, porté par le cèdre bleu de l''Atlas, le vétiver fumé et le poivre noir.',
      'عطر رجالي خشبي أنيق يرتكز على أرز الأطلس الأزرق، نجيل الهند المدخن والفلفل الأسود.',
      'Pamplemousse, Poivre Noir, Cèdre de l''Atlas, Vétiver',
      'جريب فروت، فلفل أسود، أرز الأطلس، نجيل الهند',
      'homme',
      '/images/perfume-cedre.svg',
      TRUE,
      TRUE
    ) RETURNING id INTO p4_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p4_id, '30ml', 310.00, TRUE),
      (p4_id, '50ml', 470.00, TRUE),
      (p4_id, '100ml', 720.00, TRUE);

    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Jasmin de Fès',
      'ياسمين فاس الأبيض',
      'Un bouquet nocturne de jasmin sambac et de fleur d''oranger, posé sur un voile de miel et de bois blanc.',
      'باقة ليلية آسرة من الياسمين الفاسي وزهر البرتقال على قاعدة ناعمة من العسل والأخشاب البيضاء.',
      'Néroli, Jasmin Sambac, Fleur d''Oranger, Miel Blanc',
      'نيرولي، ياسمين، زهر البرتقال، عسل أبيض',
      'femme',
      '/images/perfume-jasmin.svg',
      FALSE,
      TRUE
    ) RETURNING id INTO p5_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p5_id, '30ml', 300.00, TRUE),
      (p5_id, '50ml', 450.00, TRUE),
      (p5_id, '100ml', 690.00, TRUE);

    INSERT INTO products (
      name_fr, name_ar,
      description_fr, description_ar,
      notes_fr, notes_ar,
      category, image_url, featured, active
    ) VALUES (
      'Musc Royal & Bois Blanc',
      'مسك ملكي وخشب أبيض',
      'Pureté cristalline et tenue remarquable, associant musc tahara velouté, iris poudré et cachemire.',
      'نقاء فائق وثبات طويل الأمد يجمع بين مسك الطهارة المخملي، زهرة السوسن وخشب الكشمير.',
      'Aldéhydes Doux, Iris, Musc Blanc, Bois de Cachemire',
      'سوسن، مسك الطهارة، أخشاب الكشمير، عنبر أبيض',
      'unisexe',
      '/images/perfume-musc.svg',
      FALSE,
      TRUE
    ) RETURNING id INTO p6_id;

    INSERT INTO product_variants (product_id, volume_label, price, in_stock) VALUES
      (p6_id, '30ml', 280.00, TRUE),
      (p6_id, '50ml', 430.00, TRUE),
      (p6_id, '100ml', 650.00, TRUE);
  END IF;
END $$;
