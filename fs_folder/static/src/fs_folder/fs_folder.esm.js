import {Component, markup, proxy, signal, useOnChange, useProps} from "@odoo/owl";
import {useBus, useService} from "@web/core/utils/hooks";
import {ConfirmationDialog} from "@web/core/confirmation_dialog/confirmation_dialog";
import {Dropdown} from "@web/core/dropdown/dropdown";
import {DropdownItem} from "@web/core/dropdown/dropdown_item";
import {FileUploader} from "@web/views/fields/file_handler";
import {FsFolderItem} from "./fs_folder_item/fs_folder_item.esm";
import {SimpleDialog} from "../simple_dialog/simple_dialog.esm";
import {_t} from "@web/core/l10n/translation";
import {downloadFile} from "@web/core/network/download";
import {formatDateTime} from "@web/core/l10n/dates";
import {registry} from "@web/core/registry";
import {standardFieldProps} from "@web/views/fields/standard_field_props";
import {useDropzone} from "@web/core/dropzone/dropzone_hook";
import {usePreviewIframeViewer} from "../preview_iframe/preview_iframe_hook.esm";
const {DateTime} = luxon;

export class FsFolder extends Component {
    static serviceName = "fs.folder";
    static template = "fs_folder.FsFolder";
    static components = {
        Dropdown,
        DropdownItem,
        FileUploader,
        FsFolderItem,
    };
    props = useProps(standardFieldProps);
    dropzone = signal.ref();

    setup() {
        super.setup();
        this.service = useService(this.constructor.serviceName);
        this.dialog = useService("dialog");
        this.fileViewer = usePreviewIframeViewer();
        this.state = proxy({path: [], data: [], copy: false, sort: [], hide: []});
        this.notificationService = useService("fs_folder_notification");
        useBus(
            this.notificationService.bus,
            "folder_modified",
            this.onFolderModified.bind(this)
        );
        useOnChange(
            () => [this.props.record.resId, this.props.record.data[this.props.name]],
            () => {
                // Initialize the fields as we are changing the record
                this.state.path = [];
                this.state.copy = false;
                this.setData();
            }
        );
        useDropzone(this.dropzone, this.onDropFile.bind(this), "");
    }
    onFolderModified(event) {
        const {resId, resModel, fieldName} = event.detail;
        if (
            resId === this.props.record.resId &&
            resModel === this.props.record.resModel &&
            fieldName === this.props.name
        ) {
            this.setData();
        }
    }
    async onClickInitialize() {
        await this.service.initialize(this.props.record, this.props.name);
        this.props.record.load();
    }
    async setData() {
        if (this.props.record.data[this.props.name]) {
            this.state.data = this.sortData(
                await this.service.getData(
                    this.props.record,
                    this.props.name,
                    this.state.path
                )
            );
        }
    }
    onSort(field) {
        if (this.state.sort.length && this.state.sort[0].field.name === field.name) {
            this.state.sort[0].order =
                this.state.sort[0].order === "asc" ? "desc" : "asc";
        } else {
            const newSort = this.state.sort.filter((s) => s.field.name !== field.name);
            newSort.unshift({
                field: field,
                order: "asc",
            });
            this.state.sort = newSort;
        }
        this.state.data = this.sortData(this.state.data);
    }
    sortData(data) {
        if (!this.state.sort) {
            return data;
        }
        return data.sort((a, b) => {
            for (const sort of this.state.sort) {
                const field = sort.field;
                const order = sort.order;
                if (field.name === "name") {
                    // Special case for name field, we want to sort by type first
                    const aType = a?.type || "directory";
                    const bType = b?.type || "directory";
                    const typeOrder = aType.localeCompare(bType);
                    if (typeOrder !== 0) {
                        return typeOrder;
                    }
                }
                let cmp = (itemA, itemB) => {
                    const aValue = itemA[field.name] || field.value(itemA) || "";
                    const bValue = itemB[field.name] || field.value(itemB) || "";
                    const type = field.type || "char";
                    if (
                        (type === "char" || type === "text") &&
                        typeof aValue === "string"
                    ) {
                        // For string fields, we want to do a case-insensitive and accented
                        // character insensitive comparison based on the locale
                        return aValue.localeCompare(bValue, undefined, {
                            sensitivity: "base",
                        });
                    }
                    return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
                };
                if (typeof field?.cmp === "function") {
                    cmp = field.cmp;
                }
                const cmpResult = cmp(a, b);
                if (cmpResult !== 0) {
                    return order === "asc" ? cmpResult : -cmpResult;
                }
            }
            return 0;
        });
    }
    async onClickUnlinkFolder() {
        this.dialog.add(ConfirmationDialog, {
            body: _t(
                "Are you sure that you want to unlink this folder? The folder will be preserved on your external storage."
            ),
            confirm: () => {
                this.service
                    .unlink_folder(this.props.record, this.props.name)
                    .then(() => {
                        this.props.record.load();
                    });
            },
        });
    }
    async onClickDeleteFolder() {
        this.dialog.add(ConfirmationDialog, {
            body: _t(
                "Are you sure that you want to delete this folder? The folder will be deleted on your external storage."
            ),
            confirm: () => {
                this.service
                    .deleteFolder(this.props.record, this.props.name)
                    .then(() => {
                        this.props.record.load();
                    });
            },
        });
    }
    async onAddFile(file) {
        this.service.uploadFile(
            this.props.record,
            this.props.name,
            this.state.path,
            file,
            file.data
        );
    }
    async onDropFile(event) {
        const {files} = event.dataTransfer;
        const promises = [];
        const self = this;
        for (const file of files) {
            promises.push(
                new Promise((resolve) => {
                    var reader = new window.FileReader();
                    reader.readAsDataURL(file);
                    reader.onload = function (ev) {
                        self.service
                            .uploadFile(
                                self.props.record,
                                self.props.name,
                                self.state.path,
                                file,
                                ev.target.result.split(",")[1]
                            )
                            .then(() => resolve());
                    };
                })
            );
        }
        Promise.all(promises).then(() => {
            this.setData();
        });
    }
    async onCopy(record, move = false) {
        this.state.copy = {
            path: this.state.path.join("/"),
            record,
            move,
        };
    }
    async onPaste() {
        await this.service.pasteFile(
            this.props.record,
            this.props.name,
            this.state.path,
            this.state.copy.path,
            this.state.copy.record,
            this.state.copy.move
        );
        this.state.copy = null;
        this.setData();
    }
    async returnParent(path_index) {
        if (path_index < 0) {
            this.state.path = [];
            this.setData();
            return;
        }
        this.state.path = this.state.path.slice(0, path_index + 1);
        this.setData();
    }
    async onClickDirectory(record) {
        this.state.path = [...this.state.path, record.name];
        this.setData();
    }
    async onClickDownload(record) {
        await downloadFile(
            this.service.getFileUrl(
                this.props.record,
                this.props.name,
                this.state.path,
                record.name,
                1
            )
        );
    }
    async onClickPreview(record) {
        this.fileViewer.open(
            this.service.getFileUrl(
                this.props.record,
                this.props.name,
                this.state.path,
                record.name,
                0
            )
        );
    }
    async onClickDelete(record) {
        this.dialog.add(ConfirmationDialog, {
            body: _t("Are you sure that you want to remove this item?"),
            confirm: () => {
                this.service
                    .delete(this.props.record, this.props.name, this.state.path, record)
                    .then(() => {
                        this.setData();
                    });
            },
        });
    }
    moreActionDef() {
        /**
         * This should return an array of objects with the following properties:
         * - sequence: The sequence of the action
         * - string: The name of the action
         * - icon: The icon of the action
         * - callback: The function to call when the action is clicked
         * - directory: true if the action is for a directory
         * - file: true if the action is for a file
         *
         */
        return [
            {
                sequence: 10,
                name: _t("Rename"),
                icon: "edit",
                callback: (record) => {
                    this.dialog.add(SimpleDialog, {
                        title: _t("Rename"),
                        value: record.name,
                        confirm: (value) => {
                            this.service
                                .rename(
                                    this.props.record,
                                    this.props.name,
                                    this.state.path,
                                    record.name,
                                    value
                                )
                                .then(() => {
                                    this.setData();
                                });
                        },
                    });
                },
                directory: true,
                file: true,
            },
            {
                sequence: 30,
                name: _t("Copy"),
                icon: "content_copy",
                callback: (record) => this.onCopy(record),
                directory: true,
                file: true,
            },
            {
                sequence: 50,
                name: _t("Cut"),
                icon: "content_cut",
                callback: (record) => this.onCopy(record, true),
                directory: true,
                file: true,
            },
            {
                sequence: 99,
                name: _t("Delete"),
                icon: "delete",
                callback: (record) => this.onClickDelete(record),
                directory: true,
                file: true,
            },
        ];
    }
    fieldDef() {
        return this.fieldDefinition().sort((a, b) => a.sequence - b.sequence);
    }
    fieldDefinition() {
        /**
         * This should return an array of objects with the following properties:
         *
         * - string: The name of the field
         * - type: The type of the field
         * - name: Technical name of the field
         * */
        return [
            {
                sequence: 10,
                string: _t("Name"),
                type: "char",
                name: "name",
                value: (record) => {
                    return markup`<span><i class="p-1 oi" data-icon="${this.getIcon(
                        record
                    )}"></i>${record.name}</span>`;
                },
            },
            {
                sequence: 20,
                string: _t("Created on"),
                type: "datetime",
                optional: true,
                name: "created",
                value: (record) => {
                    if (!record.created) {
                        return "";
                    }

                    if (typeof record.created === "number") {
                        return formatDateTime(DateTime.fromSeconds(record.created));
                    }
                    return record.created;
                },
            },
            {
                sequence: 30,
                string: _t("User"),
                optional: true,
                type: "char",
                name: "uid",
            },
            {
                sequence: 40,
                string: _t("Modified on"),
                optional: true,
                type: "datetime",
                name: "mtime",
                value: (record) => {
                    if (!record.mtime) {
                        return "";
                    }

                    if (typeof record.mtime === "number") {
                        return formatDateTime(DateTime.fromSeconds(record.mtime));
                    }
                    return record.mtime;
                },
            },
        ];
    }
    onClickAddChildFolder() {
        this.dialog.add(SimpleDialog, {
            title: _t("Add Folder"),
            confirm: (value) => {
                this.service
                    .addFolder(
                        this.props.record,
                        this.props.name,
                        this.state.path,
                        value
                    )
                    .then(() => {
                        this.setData();
                    });
            },
        });
    }
    getIcon(record) {
        if (record.type === "directory") {
            return "folder";
        }
        const filename = record.name;
        const extensionStartPosition = filename.lastIndexOf(".");
        if (extensionStartPosition === -1) {
            return "description";
        }
        const extension = filename.slice(extensionStartPosition + 1);
        switch (extension.toLowerCase()) {
            case "aac":
            case "ogg":
            case "mp3":
                return "audio_file";
            case "avi":
            case "flv":
            case "mkv":
            case "mp4":
                return "video_file";
            case "css":
            case "html":
            case "js":
                return "code";
            case "csv":
                return "csv";
            case "doc":
            case "docx":
                return "description";
            case "gif":
            case "jpeg":
            case "jpg":
            case "png":
                return "image";
            case "gz":
            case "zip":
            case "archive":
                return "folder_zip";
            case "pdf":
                return "picture_as_pdf";
            case "ppt":
            case "pptx":
                return "slideshow";
            case "txt":
            case "text":
                return "article";
            case "xls":
            case "xlsx":
                return "table_chart";
            case "audio":
                return "audio_file";
            case "code":
                return "code";
            case "image":
                return "image";
            case "excel":
                return "table_chart";
            case "powerpoint":
                return "slideshow";
            case "video":
                return "video_file";
            case "word":
                return "description";
            default:
                return "description";
        }
    }
    showField(fieldName) {
        return (
            Object.values(this.state.hide).filter((item) => item === fieldName)
                .length === 0
        );
    }
    hideField(fieldName) {
        if (this.showField(fieldName)) {
            this.state.hide.push(fieldName);
        } else {
            this.state.hide.pop(fieldName);
        }
    }
}
export const FsFolderField = {
    component: FsFolder,
};

registry.category("fields").add("fs_folder", FsFolderField);
