<?php
namespace Starter\Model;
defined('ABSPATH') || exit;

/** Describe this site's content model inside Core's existing contextual Help. */
add_action('current_screen', static function (\WP_Screen $screen): void {
    $steps = [];
    $media_help = __('Upload approved images and documents, add meaningful alternative text to images, then select them in the relevant page fields. Featured, gallery and category-card images have separate uses; check the page preview after changing an assignment.', 'b2b-starter');
    if ($screen->taxonomy === 'product_collection') {
        $steps = [
            __('Choose no parent for a top-level range. To add a child at any depth, use Add child category on its parent row, or select Parent Category in the form.', 'b2b-starter'),
            __('After adding the category, choose Create content draft in its row. Edit content opens the existing page; its status and template appear alongside it. On small screens, use Show more details to reveal these columns.', 'b2b-starter'),
            __('Write the introduction and buying guide, save a draft, then preview. Publish the content page when it is ready. Classification changes take effect when saved; saving a content draft does not stage or undo them.', 'b2b-starter'),
            __('Assign products in each product editor. Products (direct) counts only products assigned here; the public range also includes descendant categories. A structural category can exist without a separate content page.', 'b2b-starter'),
            __('Website menus are separate: use Appearance → Menus to add a ready public destination. To reorganize a range, change its parent; keep the existing content page and URL. Review or restore content in Trash instead of creating a replacement.', 'b2b-starter'),
        ];
    } elseif (in_array($screen->base, ['post', 'edit'], true)) {
        $guidance = [
            'attachment' => [$media_help],
            'starter_product' => [
                __('Add the model name and summary, choose its Product Categories, and fill the fields shown by its Page Template. Standard and Simple are layouts for the same product, not different products.', 'b2b-starter'),
                __('Use the field tabs for photographs, specifications, documents and description. Add complete rows and drag to reorder them. Shared factory facts belong in Business Profile. Save a draft and preview before publishing; reopen it to make later updates.', 'b2b-starter'),
            ],
            'starter_category' => [
                __('Start from Products → Categories to create a range or open its content page. Represented product category selects the category this page describes; it does not select its parent.', 'b2b-starter'),
                __('Write the introduction, media modules and buying guide in the field tabs. Products are listed automatically by classification, including descendants. Save Draft and Preview keep the content unpublished; Publish makes this page public. Website menus are managed separately.', 'b2b-starter'),
            ],
            'starter_industry' => [
                __('Use one page for a buyer application or industry solution. Fill the visible field tabs with the operating problem, solution, evidence and related products; product classification is managed under Products.', 'b2b-starter'),
                __('Save a draft and preview the complete page. Publish when ready, then add a menu entry only if the page needs one. Reopen this record for later updates.', 'b2b-starter'),
            ],
            'starter_profile' => [
                __('Manage shared company, contact and factory facts here. Pages that use these fields read the same saved values; check those pages after updating. Website contact information does not configure the inquiry recipient or email connection.', 'b2b-starter'),
            ],
            'page' => [
                __('Use Pages for standalone information. Product ranges belong under Products → Categories; products and industry solutions have their own entries. Edit the fields consumed by the selected Page Template. Use the main body when that template uses it.', 'b2b-starter'),
                __('Save a draft and preview, then publish when ready. Publication and adding a link to the website menu are separate operations. Edit search titles and descriptions in Rank Math; a published page may still be excluded from search indexing.', 'b2b-starter'),
            ],
            'post' => [
                __('Use Posts for articles and knowledge content. Edit the article body, featured image, excerpt and article categories. These article categories are separate from Product Categories.', 'b2b-starter'),
                __('Save a draft and preview before publishing. Edit the search title and description in Rank Math. Reopen the same article for later updates.', 'b2b-starter'),
            ],
        ];
        $steps = $guidance[$screen->post_type] ?? [];
    } elseif ($screen->id === 'nav-menus') {
        $steps = [__('Choose the menu and its display location. If product ranges are missing from Add menu items, enable Product Categories or Product Category Pages in Screen Options, then open that panel and choose View All. Add ready destinations, drag to order or indent child entries, then save. Menu indentation changes navigation, not product-category parents. A custom link does not publish its destination.', 'b2b-starter')];
    } elseif (in_array($screen->base, ['upload', 'media'], true)) {
        $steps = [$media_help];
    }
    if (!$steps) return;
    $content = '<ol>';
    foreach ($steps as $step) $content .= '<li><p>' . esc_html($step) . '</p></li>';
    $content .= '</ol><p>' . esc_html__('You can also ask Codex to make these changes in ordinary language, using the record, image or menu names you know and the existing site context.', 'b2b-starter') . '</p>';
    $screen->add_help_tab(['id' => 'starter-content-workflow', 'title' => __('Managing this catalogue', 'b2b-starter'), 'content' => $content]);
});
