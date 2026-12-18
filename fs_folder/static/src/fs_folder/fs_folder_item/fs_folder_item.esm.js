import {Component, t, useProps} from "@odoo/owl";
import {Dropdown} from "@web/core/dropdown/dropdown";
import {DropdownItem} from "@web/core/dropdown/dropdown_item";

export class FsFolderItem extends Component {
    static template = "fs_folder.FsFolderItem";
    static components = {
        Dropdown,
        DropdownItem,
    };
    props = useProps({
        record: t.object(),
        fieldDef: t.array(),
        moreActionDef: t.array(),
        showField: t.function(),
        onClickDirectory: t.function(),
        onClickPreview: t.function(),
        onClickDownload: t.function(),
    });

    items() {
        return this.props.moreActionDef
            .filter(
                (item) =>
                    (item.directory && this.props.record.type === "directory") ||
                    (item.file && this.props.record.type === "file")
            )
            .sort((a, b) => a.sequence - b.sequence || a.name.localeCompare(b.name));
    }
    onClick() {
        if (this.props.record.type === "directory") {
            this.props.onClickDirectory(this.props.record);
        } else {
            this.props.onClickPreview(this.props.record);
        }
    }
}
