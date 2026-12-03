<?php
/** Approved corporate Home: buyer navigation, company evidence and shared inquiry. */
$home = Starter\Theme\home_v2_data();
$context = get_query_var('home_template_context');
$legacy = $context['home'] ?? Starter\Theme\homepage_data();
$products_url = get_post_type_archive_link('starter_product');
?>
<main id="main" class="home-showcase">
<section class="home-hero<?php echo has_post_thumbnail() ? ' has-media' : ''; ?>">
    <?php if (has_post_thumbnail()) : ?><div class="home-hero-background"><?php the_post_thumbnail('full', ['loading' => 'eager', 'fetchpriority' => 'high', 'decoding' => 'async', 'sizes' => '100vw']); ?></div><?php endif; ?>
    <div class="shell home-hero-inner"><div class="home-hero-copy">
        <?php if ($home['overline'] !== '') : ?><p class="home-eyebrow"><?php echo esc_html($home['overline']); ?></p><?php endif; ?>
        <h1><?php the_title(); ?></h1>
        <?php if ($home['description'] !== '') : ?><p class="home-leader"><?php echo esc_html($home['description']); ?></p><?php endif; ?>
        <div class="home-hero-actions"><a class="button" href="<?php echo esc_url($products_url); ?>">Browse products</a><a class="ghost-button" href="<?php echo esc_url(Starter\Theme\contact_url()); ?>">Contact us</a></div>
    </div></div>
</section>
<?php if ($home['ranges']) : ?>
<section class="home-band home-ranges"><div class="shell">
    <?php Starter\Theme\component_section_heading(['title' => $home['ranges_title'], 'link' => ['url' => $products_url, 'label' => 'All products']]); ?>
    <div class="home-range-grid">
    <?php foreach ($home['ranges'] as $range) : ?>
    <a class="home-range-card" href="<?php echo esc_url($range['url']); ?>">
        <?php if ($range['image']) : ?><div class="home-range-photo"><?php echo wp_get_attachment_image($range['image'], 'medium_large', false, ['loading' => 'lazy', 'decoding' => 'async']); ?></div><?php endif; ?>
        <h3><?php echo esc_html($range['title']); ?></h3>
    </a><?php endforeach; ?>
    </div>
</div></section>
<?php endif; ?>
<?php if ($legacy['sections']['products']['enabled']) : ?>
<section class="home-band home-products"><div class="shell">
<?php Starter\Theme\component_section_heading(['title' => $legacy['sections']['products']['title']]); ?>
<?php Starter\Theme\component_card_grid(['query_args' => ['post_type' => 'starter_product', 'posts_per_page' => $legacy['sections']['products']['count']], 'title_tag' => 'h3']); ?>
</div></section>
<?php endif; ?>
<?php if (Starter\Theme\has_rich_content($home['company']['body'])) : ?>
<div class="home-band home-company-band home-band-gray"><div class="shell"><?php Starter\Theme\component_company_intro($home['company']); ?></div></div>
<?php endif; ?>
<?php Starter\Theme\home_v2_media_section($home['sections']['delivery'], 'delivery', true); ?>
<?php Starter\Theme\home_v2_media_section($home['sections']['quality'], 'quality', false, $home['documents']); ?>
<?php if ($home['proof']['enabled']) : ?>
<section class="home-proof-band<?php echo $home['proof']['image'] ? ' has-background' : ''; ?>" aria-label="Company facts, clients and certifications">
    <?php if ($home['proof']['image']) : ?><div class="home-proof-background" aria-hidden="true"><?php echo wp_get_attachment_image($home['proof']['image'], 'full', false, ['alt' => '', 'loading' => 'lazy', 'decoding' => 'async', 'sizes' => '100vw']); ?></div><?php endif; ?>
    <div class="shell home-proof-inner">
    <?php if ($home['proof']['title'] !== '' || $home['proof']['intro'] !== '') : ?><div class="home-proof-copy">
        <?php if ($home['proof']['title'] !== '') : ?><h2><?php echo esc_html($home['proof']['title']); ?></h2><?php endif; ?>
        <?php if ($home['proof']['intro'] !== '') : ?><p><?php echo esc_html($home['proof']['intro']); ?></p><?php endif; ?>
    </div><?php endif; ?>
    <?php if ($home['proof']['facts']) : ?><dl class="home-facts">
    <?php foreach ($home['proof']['facts'] as $fact) : ?><div><dt><?php echo esc_html($fact['label']); ?></dt><dd><?php echo esc_html($fact['value']); ?></dd></div><?php endforeach; ?>
    </dl><?php endif; ?>
    <?php if ($home['clients']) : ?><ul class="home-client-logos" aria-label="Client logos">
    <?php foreach ($home['clients'] as $client) : ?><li>
        <?php if ($client['url'] !== '') : ?><a href="<?php echo esc_url($client['url']); ?>" aria-label="<?php echo esc_attr($client['name']); ?>"><?php endif; ?>
        <?php echo wp_get_attachment_image($client['image'], 'medium', false, ['alt' => $client['name'], 'loading' => 'lazy', 'decoding' => 'async']); ?>
        <?php if ($client['url'] !== '') : ?></a><?php endif; ?>
    </li><?php endforeach; ?>
    </ul><?php endif; ?>
    <?php if ($home['proof']['certifications']) : ?><ul class="home-certifications" aria-label="Certifications">
    <?php foreach ($home['proof']['certifications'] as $certificate) : ?><li><strong><?php echo esc_html($certificate['name']); ?></strong><?php if ($certificate['note'] !== '') : ?><span><?php echo esc_html($certificate['note']); ?></span><?php endif; ?></li><?php endforeach; ?>
    </ul><?php endif; ?>
</div></section>
<?php endif; ?>
<?php if ($home['applications']) : ?>
<section class="home-band home-applications home-band-gray"><div class="shell">
    <h2><?php echo esc_html($home['applications_title']); ?></h2>
    <div class="home-application-grid">
    <?php foreach ($home['applications'] as $application) : ?><article class="home-application-card">
        <?php if ($application['image']) : ?><div class="home-photo"><?php echo wp_get_attachment_image($application['image'], 'medium_large', false, ['loading' => 'lazy', 'decoding' => 'async']); ?></div><?php endif; ?>
        <h3><?php echo esc_html($application['title']); ?></h3>
        <?php if ($application['text'] !== '') : ?><p><?php echo esc_html($application['text']); ?></p><?php endif; ?>
        <?php Starter\Theme\home_v2_text_link($application['link']); ?>
    </article><?php endforeach; ?>
    </div>
</div></section>
<?php endif; ?>
<?php if ($home['process']) : ?>
<section class="home-band home-process"><div class="shell">
    <h2><?php echo esc_html($home['process_title']); ?></h2>
    <ol class="home-process-grid">
    <?php foreach ($home['process'] as $index => $step) : ?><li>
        <span class="home-step-number" aria-hidden="true"><?php echo esc_html(sprintf('%02d', $index + 1)); ?></span>
        <h3><?php echo esc_html($step['title']); ?></h3><p><?php echo esc_html($step['text']); ?></p>
    </li><?php endforeach; ?>
    </ol>
</div></section>
<?php endif; ?>
<?php if ($home['articles']) : ?>
<section class="home-band home-articles home-band-gray"><div class="shell">
    <?php Starter\Theme\component_section_heading(['title' => $home['articles_title'], 'link' => ['url' => get_permalink((int) get_option('page_for_posts')) ?: home_url('/blog/'), 'label' => 'All articles']]); ?>
    <?php Starter\Theme\component_related_blog_cards(['posts' => $home['articles']]); ?>
</div></section>
<?php endif; ?>
<?php if ($home['faq'] || $home['inquiry']) : ?>
<section class="home-band home-faq-inquiry"><div class="shell home-inquiry-layout<?php echo $home['faq'] && $home['inquiry'] ? ' has-both' : ' has-one'; ?>">
    <?php if ($home['faq']) : ?><div class="home-faq">
        <h2><?php echo esc_html($home['faq_title']); ?></h2>
        <?php Starter\Theme\component_faq(['rows' => $home['faq']]); ?>
    </div><?php endif; ?>
    <?php if ($home['inquiry']) Starter\Theme\component_product_inquiry(); ?>
</div></section>
<?php endif; ?>
</main>
