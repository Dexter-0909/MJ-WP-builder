<?php
/**
 * Global topbar and primary navigation.
 *
 * @package b2b-starter
 */

$topbar = Starter\Theme\get_setting('topbar_text');
$email = Starter\Theme\get_setting('contact_email');
?>
<?php if ($topbar) : ?><div class="topbar"><div class="shell"><span><?php echo esc_html($topbar); ?></span><?php if ($email) : ?><a href="mailto:<?php echo esc_attr($email); ?>"><?php echo esc_html($email); ?></a><?php endif; ?></div></div><?php endif; ?>
<header class="site-header"><div class="shell">
<div class="brand"><?php if (has_custom_logo()) : the_custom_logo(); else : ?><a href="<?php echo esc_url(home_url('/')); ?>"><?php bloginfo('name'); ?></a><?php endif; ?></div>
<button class="nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="primary-nav"><span></span><span></span><span></span></button>
<nav id="primary-nav" class="primary-nav" aria-label="Primary"><?php
wp_nav_menu([
    'theme_location' => 'primary',
    'container' => false,
    'fallback_cb' => 'wp_page_menu',
    'depth' => 3,
]);
?></nav>
<?php get_template_part('parts/language-switcher'); ?>
<a class="button header-cta" href="<?php echo esc_url(Starter\Theme\contact_url()); ?>"><?php echo esc_html(Starter\Theme\get_setting('header_cta_label', 'Request a quote')); ?></a>
</div></header>
