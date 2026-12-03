<?php
/** Global footer: brand, native menus and shared contact/social values. */
$explore = Starter\Theme\footer_menu('footer_explore');
$products = Starter\Theme\footer_menu('footer_products');
$legal = Starter\Theme\footer_menu('footer_legal');
$social = Starter\Theme\footer_social_links();
$about = trim(Starter\Theme\get_setting('footer_about'));
$email = sanitize_email(Starter\Theme\get_setting('contact_email'));
$phone = trim(Starter\Theme\get_setting('contact_phone'));
$phone_link = preg_replace('/[^0-9+]/', '', $phone);
$address = trim(Starter\Theme\get_setting('contact_address'));
$hours = trim(Starter\Theme\get_setting('contact_hours'));
$has_contact = $email !== '' || $phone !== '' || $address !== '' || $hours !== '';
$columns = 1 + (int) ($explore !== '') + (int) ($products !== '') + (int) $has_contact;
?>
<footer class="site-footer site-footer-minimal"><div class="shell">
<div class="footer-grid footer-columns-<?php echo esc_attr((string) $columns); ?>">
<div class="footer-identity">
    <div class="footer-brand"><?php if (has_custom_logo()) : the_custom_logo(); else : ?><a href="<?php echo esc_url(home_url('/')); ?>"><?php bloginfo('name'); ?></a><?php endif; ?></div>
    <?php if ($about !== '') : ?><p class="footer-about"><?php echo esc_html($about); ?></p><?php endif; ?>
    <?php if ($social) : ?><ul class="footer-social" aria-label="<?php esc_attr_e('Social channels', 'b2b-starter'); ?>">
    <?php foreach ($social as $channel) : ?><li><a href="<?php echo esc_url($channel['url']); ?>" target="_blank" rel="noopener noreferrer" aria-label="<?php echo esc_attr($channel['label'] . __(' (opens in a new tab)', 'b2b-starter')); ?>">
    <?php if ($channel['icon']) echo wp_get_attachment_image($channel['icon'], 'thumbnail', false, ['alt' => '', 'loading' => 'lazy']); else echo Starter\Theme\footer_social_icon($channel['platform']); ?>
    </a></li><?php endforeach; ?></ul><?php endif; ?>
</div>
<?php if ($explore !== '') : ?><nav class="footer-navigation" aria-label="<?php esc_attr_e('Footer core pages', 'b2b-starter'); ?>"><h2><?php echo esc_html(get_theme_mod('footer_explore_title', 'Explore')); ?></h2><?php echo $explore; ?></nav><?php endif; ?>
<?php if ($products !== '') : ?><nav class="footer-navigation" aria-label="<?php esc_attr_e('Footer products', 'b2b-starter'); ?>"><h2><?php echo esc_html(get_theme_mod('footer_products_title', 'Products')); ?></h2><?php echo $products; ?></nav><?php endif; ?>
<?php if ($has_contact) : ?><div class="footer-contact"><h2><?php echo esc_html(get_theme_mod('footer_contact_title', 'Contact')); ?></h2><address>
    <?php if ($email !== '') : ?><a href="mailto:<?php echo esc_attr($email); ?>"><?php echo esc_html($email); ?></a><?php endif; ?>
    <?php if ($phone !== '') : ?><?php if ($phone_link !== '' && preg_match('/[0-9]/', $phone_link)) : ?><a href="tel:<?php echo esc_attr($phone_link); ?>"><?php echo esc_html($phone); ?></a><?php else : ?><span><?php echo esc_html($phone); ?></span><?php endif; ?><?php endif; ?>
    <?php if ($address !== '') : ?><span><?php echo nl2br(esc_html($address)); ?></span><?php endif; ?>
    <?php if ($hours !== '') : ?><span><?php echo esc_html($hours); ?></span><?php endif; ?>
</address></div><?php endif; ?>
</div>
<div class="footer-bottom"><small>© <?php echo esc_html(wp_date('Y')); ?> <?php bloginfo('name'); ?>. <?php esc_html_e('All rights reserved.', 'b2b-starter'); ?></small>
<?php if ($legal !== '') : ?><nav aria-label="<?php esc_attr_e('Legal links', 'b2b-starter'); ?>"><?php echo $legal; ?></nav><?php endif; ?>
</div></div></footer>
