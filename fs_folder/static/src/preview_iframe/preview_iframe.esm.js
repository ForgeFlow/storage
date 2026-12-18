import {Component, t, useProps} from "@odoo/owl";

export class PreviewIframe extends Component {
    static template = "fs_folder.PreviewIframe";
    props = useProps({
        url: t.string(),
        onClose: t.function().optional(),
    });

    onCloseClick() {
        if (this.props.onClose) {
            this.props.onClose();
        }
    }
}
